import { NextResponse } from "next/server";
import { getDb, withTransaction } from "@/lib/db";
import {
  cookieOptions,
  createCustomerCookieValue,
  CUSTOMER_COOKIE_NAME,
  getCustomerContextFromCookie,
} from "@/lib/auth";
import { generateId, generateToken, sha256 } from "@/lib/crypto";
import { getClientIp, handleApiError, jsonError, jsonOk } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime";
import {
  CustomerJoinSchema,
  isValidIndianMobile,
  normalizeIndianMobile,
} from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`join:${ip}`, 25, 60_000);
    if (!rate.allowed) {
      return jsonError(
        429,
        "RATE_LIMITED",
        `Too many table join attempts. Please wait ${rate.retryAfterSeconds}s and try again.`
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = CustomerJoinSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Please check your details and try again.");
    }

    const { restaurantSlug, tableToken, phoneNumber, assistedMode, guestLabel, confirmTableSwitch, joinPin } =
      parsed.data;

    let normalizedPhone: string | null = null;
    if (!assistedMode) {
      if (!phoneNumber || !isValidIndianMobile(phoneNumber)) {
        return jsonError(
          400,
          "INVALID_PHONE",
          "Please enter a valid 10-digit Indian mobile number (starting with 6–9), or choose assisted ordering."
        );
      }
      normalizedPhone = normalizeIndianMobile(phoneNumber);
    }

    const db = getDb();
    const lookup = db
      .prepare(
        `SELECT r.id AS restaurant_id, r.slug AS restaurant_slug, r.name AS restaurant_name,
                t.id AS table_id, t.table_number, t.display_label AS table_label,
                qi.is_active AS qr_active,
                rs.allow_assisted_ordering
         FROM qr_identifiers qi
         JOIN tables t ON t.id = qi.table_id
         JOIN restaurants r ON r.id = qi.restaurant_id
         JOIN restaurant_settings rs ON rs.restaurant_id = r.id
         WHERE qi.token = ? AND r.slug = ? AND t.is_active = 1`
      )
      .get(tableToken, restaurantSlug) as
      | {
          restaurant_id: string;
          restaurant_slug: string;
          restaurant_name: string;
          table_id: string;
          table_number: number;
          table_label: string;
          qr_active: number;
          allow_assisted_ordering: number;
        }
      | undefined;

    if (!lookup || lookup.qr_active !== 1) {
      return jsonError(
        404,
        "INVALID_QR",
        "This table QR code is invalid or no longer active. Please ask a staff member for assistance."
      );
    }

    if (assistedMode && lookup.allow_assisted_ordering !== 1) {
      return jsonError(403, "ASSISTED_DISABLED", "Please ask a waiter to place an assisted order for you.");
    }

    const activeSession = db
      .prepare(
        `SELECT id, status, require_join_pin, join_pin
         FROM dining_sessions
         WHERE table_id = ? AND status IN ('open', 'final_bill_requested')
         LIMIT 1`
      )
      .get(lookup.table_id) as
      | { id: string; status: string; require_join_pin: number; join_pin: string | null }
      | undefined;

    if (!activeSession) {
      return jsonError(
        409,
        "TABLE_CLOSED",
        `${lookup.table_label} does not have an active dining session right now. Please ask a staff member to open your table.`
      );
    }

    if (activeSession.require_join_pin === 1 && activeSession.join_pin !== (joinPin ?? "")) {
      return jsonError(
        403,
        "JOIN_PIN_REQUIRED",
        "Please enter the 4-digit table code provided by your server."
      );
    }

    // Check if customer already has an active session on a different table
    const existingCtx = await getCustomerContextFromCookie();
    if (
      existingCtx &&
      existingCtx.sessionStatus !== "closed" &&
      existingCtx.diningSessionId !== activeSession.id &&
      !confirmTableSwitch
    ) {
      return jsonError(
        409,
        "CONFIRM_TABLE_SWITCH",
        `You are currently seated at ${existingCtx.tableLabel}. Switch to ${lookup.table_label}?`,
        {
          currentTableLabel: existingCtx.tableLabel,
          targetTableLabel: lookup.table_label,
        }
      );
    }

    // If already a valid member of this exact active session, preserve membership cleanly
    if (existingCtx && existingCtx.diningSessionId === activeSession.id) {
      return jsonOk({
        joined: true,
        reusedSession: true,
        diningSessionId: activeSession.id,
        tableLabel: lookup.table_label,
      });
    }

    const memberToken = generateToken(32);
    const memberTokenHash = sha256(memberToken);

    const created = withTransaction((tx) => {
      if (existingCtx && existingCtx.diningSessionId !== activeSession.id) {
        tx.prepare(`UPDATE dining_session_members SET revoked_at = datetime('now') WHERE id = ?`).run(
          existingCtx.memberId
        );
      }

      const memberCountRow = tx
        .prepare(
          `SELECT COUNT(*) AS c FROM dining_session_members WHERE dining_session_id = ?`
        )
        .get(activeSession.id) as { c: number };

      const contactId = generateId("ctc");
      tx.prepare(
        `INSERT INTO customer_contact_records (id, restaurant_id, country_code, phone_number, is_verified, assisted_mode)
         VALUES (?, ?, '+91', ?, 0, ?)`
      ).run(contactId, lookup.restaurant_id, normalizedPhone, assistedMode ? 1 : 0);

      const memberId = generateId("mem");
      const label =
        guestLabel?.trim() ||
        (normalizedPhone
          ? `Guest ••${normalizedPhone.slice(-4)}`
          : `Table Guest ${memberCountRow.c + 1}`);

      tx.prepare(
        `INSERT INTO dining_session_members (
          id, restaurant_id, dining_session_id, contact_record_id, member_token_hash, guest_label, is_assisted
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        memberId,
        lookup.restaurant_id,
        activeSession.id,
        contactId,
        memberTokenHash,
        label,
        assistedMode ? 1 : 0
      );

      return { memberId, label };
    });

    publishRealtimeEvent({
      type: "session_updated",
      restaurantId: lookup.restaurant_id,
      diningSessionId: activeSession.id,
    });

    const cookieVal = createCustomerCookieValue({
      memberId: created.memberId,
      diningSessionId: activeSession.id,
      restaurantId: lookup.restaurant_id,
      memberToken,
      issuedAt: new Date().toISOString(),
    });

    const response = NextResponse.json({
      joined: true,
      diningSessionId: activeSession.id,
      tableLabel: lookup.table_label,
      guestLabel: created.label,
      phoneVerified: false,
    });
    response.cookies.set(CUSTOMER_COOKIE_NAME, cookieVal, cookieOptions());
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
