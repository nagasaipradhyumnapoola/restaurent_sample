import { NextResponse } from "next/server";
import { getDb, withTransaction } from "@/lib/db";
import {
  cookieOptions,
  createCustomerCookieValue,
  CUSTOMER_COOKIE_NAME,
  getCustomerContextFromCookie,
  requireActiveCustomer,
} from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { generateId, generateToken, sha256 } from "@/lib/crypto";
import { getClientIp, handleApiError, jsonError, jsonOk } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime";
import {
  getCustomerSessionSnapshot,
  getMenuForRestaurant,
} from "@/lib/services/table-state";
import {
  AssistanceCreateSchema,
  CancellationRequestCreateSchema,
  CartUpsertSchema,
  CustomerJoinSchema,
  isValidIndianMobile,
  normalizeIndianMobile,
  OrderSubmitSchema,
} from "@/lib/validation";
import { recalculateSessionBill } from "@/lib/billing";

export async function handleCustomerJoin(request: Request) {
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

    const {
      restaurantSlug,
      tableToken,
      phoneNumber,
      assistedMode,
      guestLabel,
      confirmTableSwitch,
      joinPin,
    } = parsed.data;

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

    const db = await getDb();
    const lookup = await db.queryOne<{
      restaurant_id: string;
      restaurant_slug: string;
      restaurant_name: string;
      table_id: string;
      table_number: number;
      table_label: string;
      qr_active: number;
      allow_assisted_ordering: number;
    }>(
      `SELECT r.id AS restaurant_id, r.slug AS restaurant_slug, r.name AS restaurant_name,
              t.id AS table_id, t.table_number, t.display_label AS table_label,
              qi.is_active AS qr_active,
              rs.allow_assisted_ordering
       FROM qr_identifiers qi
       JOIN tables t ON t.id = qi.table_id
       JOIN restaurants r ON r.id = qi.restaurant_id
       JOIN restaurant_settings rs ON rs.restaurant_id = r.id
       WHERE qi.token = ? AND r.slug = ? AND t.is_active = 1`,
      [tableToken, restaurantSlug]
    );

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

    const activeSession = await db.queryOne<{
      id: string;
      status: string;
      require_join_pin: number;
      join_pin: string | null;
    }>(
      `SELECT id, status, require_join_pin, join_pin
       FROM dining_sessions
       WHERE table_id = ? AND status IN ('open', 'final_bill_requested')
       LIMIT 1`,
      [lookup.table_id]
    );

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

    if (existingCtx && existingCtx.diningSessionId === activeSession.id) {
      const snapshot = await getCustomerSessionSnapshot(db, activeSession.id, existingCtx.memberId);
      const menu = await getMenuForRestaurant(db, lookup.restaurant_id);
      return jsonOk({
        joined: true,
        reusedSession: true,
        diningSessionId: activeSession.id,
        tableLabel: lookup.table_label,
        sessionData: snapshot ? { ...snapshot, menu } : null,
      });
    }

    const memberToken = generateToken(32);
    const memberTokenHash = sha256(memberToken);

    const created = await withTransaction(async (tx) => {
      if (existingCtx && existingCtx.diningSessionId !== activeSession.id) {
        await tx.execute(
          `UPDATE dining_session_members SET revoked_at = datetime('now') WHERE id = ?`,
          [existingCtx.memberId]
        );
      }

      const memberCountRow = await tx.queryOne<{ c: number }>(
        `SELECT COUNT(*) AS c FROM dining_session_members WHERE dining_session_id = ?`,
        [activeSession.id]
      );

      const contactId = generateId("ctc");
      await tx.execute(
        `INSERT INTO customer_contact_records (id, restaurant_id, country_code, phone_number, is_verified, assisted_mode)
         VALUES (?, ?, '+91', ?, 0, ?)`,
        [contactId, lookup.restaurant_id, normalizedPhone, assistedMode ? 1 : 0]
      );

      const memberId = generateId("mem");
      const label =
        guestLabel?.trim() ||
        (normalizedPhone
          ? `Guest ••${normalizedPhone.slice(-4)}`
          : `Table Guest ${(memberCountRow?.c ?? 0) + 1}`);

      await tx.execute(
        `INSERT INTO dining_session_members (
          id, restaurant_id, dining_session_id, contact_record_id, member_token_hash, guest_label, is_assisted
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          memberId,
          lookup.restaurant_id,
          activeSession.id,
          contactId,
          memberTokenHash,
          label,
          assistedMode ? 1 : 0,
        ]
      );

      return { memberId, label };
    });

    publishRealtimeEvent({
      type: "session_updated",
      restaurantId: lookup.restaurant_id,
      diningSessionId: activeSession.id,
    });

    const snapshot = await getCustomerSessionSnapshot(db, activeSession.id, created.memberId);
    const menu = await getMenuForRestaurant(db, lookup.restaurant_id);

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
      sessionData: snapshot ? { ...snapshot, menu } : null,
    });
    response.cookies.set(CUSTOMER_COOKIE_NAME, cookieVal, cookieOptions(request));
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleCustomerSessionGet() {
  try {
    const ctx = await getCustomerContextFromCookie();
    if (!ctx) {
      return jsonError(401, "SESSION_REQUIRED", "No active table session found.");
    }
    if (ctx.sessionStatus === "closed") {
      return jsonError(403, "SESSION_CLOSED", "This dining session has been closed.");
    }

    const db = await getDb();
    const snapshot = await getCustomerSessionSnapshot(db, ctx.diningSessionId, ctx.memberId);
    if (!snapshot) {
      return jsonError(404, "SESSION_NOT_FOUND", "Dining session no longer exists.");
    }

    const menu = await getMenuForRestaurant(db, ctx.restaurantId);
    return jsonOk({
      ...snapshot,
      menu,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleCustomerSessionDelete() {
  const response = NextResponse.json({ left: true });
  response.cookies.delete(CUSTOMER_COOKIE_NAME);
  return response;
}

export async function handleCartUpsert(request: Request) {
  try {
    const ctx = await requireActiveCustomer(false);
    const body = await request.json().catch(() => null);
    const parsed = CartUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Invalid cart item update.");
    }

    const { menuItemId, variantId, quantityDelta, quantity, specialInstructions, cartItemId } =
      parsed.data;

    const result = await withTransaction(async (db) => {
      const session = await db.queryOne<{ status: string }>(
        `SELECT status FROM dining_sessions WHERE id = ?`,
        [ctx.diningSessionId]
      );

      if (!session || session.status === "closed" || session.status === "settled") {
        return {
          error: jsonError(409, "SESSION_LOCKED", "This dining session cannot accept new cart updates."),
        };
      }

      const menuItem = await db.queryOne<{ id: string; is_available: number; display_name: string }>(
        `SELECT id, is_available, display_name FROM menu_items WHERE id = ? AND restaurant_id = ?`,
        [menuItemId, ctx.restaurantId]
      );

      if (!menuItem) {
        return { error: jsonError(404, "ITEM_NOT_FOUND", "Menu item not found.") };
      }

      let resolvedVariantId: string | null = variantId ?? null;
      if (resolvedVariantId) {
        const variant = await db.queryOne<{ id: string; is_available: number }>(
          `SELECT id, is_available FROM menu_item_variants WHERE id = ? AND menu_item_id = ? AND restaurant_id = ?`,
          [resolvedVariantId, menuItemId, ctx.restaurantId]
        );
        if (!variant) {
          return { error: jsonError(404, "VARIANT_NOT_FOUND", "Selected portion variant was not found.") };
        }
        if (variant.is_available !== 1 && (quantityDelta === undefined || quantityDelta > 0)) {
          return {
            error: jsonError(409, "ITEM_UNAVAILABLE", `${menuItem.display_name} is currently unavailable.`),
          };
        }
      } else {
        const defaultVariant = await db.queryOne<{ id: string }>(
          `SELECT id FROM menu_item_variants WHERE menu_item_id = ? AND is_default = 1 LIMIT 1`,
          [menuItemId]
        );
        if (defaultVariant) {
          resolvedVariantId = defaultVariant.id;
        }
      }

      const cart = await db.queryOne<{ id: string }>(
        `SELECT id FROM shared_carts WHERE dining_session_id = ?`,
        [ctx.diningSessionId]
      );

      if (!cart) {
        return { error: jsonError(404, "CART_NOT_FOUND", "Table cart not found.") };
      }

      const existingItem = cartItemId
        ? await db.queryOne<{ id: string; quantity: number; special_instructions: string }>(
            `SELECT * FROM cart_items WHERE id = ? AND cart_id = ?`,
            [cartItemId, cart.id]
          )
        : await db.queryOne<{ id: string; quantity: number; special_instructions: string }>(
            `SELECT * FROM cart_items
             WHERE cart_id = ? AND menu_item_id = ?
               AND ((variant_id IS NULL AND ? IS NULL) OR variant_id = ?)
               AND special_instructions = ?`,
            [cart.id, menuItemId, resolvedVariantId, resolvedVariantId, specialInstructions ?? ""]
          );

      const nextQty =
        quantity !== undefined
          ? quantity
          : (existingItem?.quantity ?? 0) + (quantityDelta ?? 1);

      if (nextQty > 0 && menuItem.is_available !== 1 && nextQty >= (existingItem?.quantity ?? 0)) {
        return {
          error: jsonError(
            409,
            "ITEM_UNAVAILABLE",
            `${menuItem.display_name} is currently unavailable at the kitchen.`
          ),
        };
      }

      if (nextQty <= 0) {
        if (existingItem) {
          await db.execute(`DELETE FROM cart_items WHERE id = ?`, [existingItem.id]);
        }
      } else if (existingItem) {
        await db.execute(
          `UPDATE cart_items
           SET quantity = ?,
               special_instructions = COALESCE(?, special_instructions),
               updated_at = datetime('now')
           WHERE id = ?`,
          [nextQty, specialInstructions !== undefined ? specialInstructions : null, existingItem.id]
        );
      } else {
        await db.execute(
          `INSERT INTO cart_items (
            id, restaurant_id, cart_id, menu_item_id, variant_id, quantity, special_instructions, added_by_member_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateId("ci"),
            ctx.restaurantId,
            cart.id,
            menuItemId,
            resolvedVariantId,
            nextQty,
            specialInstructions ?? "",
            ctx.memberId,
          ]
        );
      }

      await db.execute(
        `UPDATE shared_carts SET version = version + 1, updated_at = datetime('now') WHERE id = ?`,
        [cart.id]
      );

      return { snapshot: await getCustomerSessionSnapshot(db, ctx.diningSessionId, ctx.memberId) };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "cart_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    return jsonOk({ cart: result.snapshot?.cart });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleCartClear() {
  try {
    const ctx = await requireActiveCustomer(false);
    await withTransaction(async (db) => {
      const cart = await db.queryOne<{ id: string }>(
        `SELECT id FROM shared_carts WHERE dining_session_id = ?`,
        [ctx.diningSessionId]
      );
      if (cart) {
        await db.execute(`DELETE FROM cart_items WHERE cart_id = ?`, [cart.id]);
        await db.execute(
          `UPDATE shared_carts SET version = version + 1, updated_at = datetime('now') WHERE id = ?`,
          [cart.id]
        );
      }
    });

    publishRealtimeEvent({
      type: "cart_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    const db = await getDb();
    const snapshot = await getCustomerSessionSnapshot(db, ctx.diningSessionId, ctx.memberId);
    return jsonOk({ cart: snapshot?.cart });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleOrderSubmit(request: Request) {
  try {
    const ctx = await requireActiveCustomer(false);
    const ip = getClientIp(request);
    const rate = checkRateLimit(`order:${ctx.diningSessionId}:${ip}`, 12, 60_000);
    if (!rate.allowed) {
      return jsonError(
        429,
        "RATE_LIMITED",
        `Please wait ${rate.retryAfterSeconds}s before submitting another order.`
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = OrderSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Missing idempotency key for order submission.");
    }

    const { idempotencyKey } = parsed.data;
    const db = await getDb();

    const existingKey = await db.queryOne<{ response_json: string }>(
      `SELECT response_json FROM idempotency_keys WHERE key = ? AND scope = ?`,
      [idempotencyKey, `order:${ctx.diningSessionId}`]
    );

    if (existingKey) {
      return jsonOk(JSON.parse(existingKey.response_json));
    }

    const txResult = await withTransaction(async (tx) => {
      const lockedKey = await tx.queryOne<{ response_json: string }>(
        `SELECT response_json FROM idempotency_keys WHERE key = ? AND scope = ?`,
        [idempotencyKey, `order:${ctx.diningSessionId}`]
      );
      if (lockedKey) {
        return { replay: JSON.parse(lockedKey.response_json) };
      }

      const session = await tx.queryOne<{ status: string }>(
        `SELECT status FROM dining_sessions WHERE id = ?`,
        [ctx.diningSessionId]
      );

      if (!session || session.status === "closed" || session.status === "settled") {
        return {
          error: jsonError(
            409,
            "SESSION_LOCKED",
            "This dining session is settled or closed. Ask staff to reopen the table before ordering more."
          ),
        };
      }

      const settings = await tx.queryOne<{ order_approval_required: number }>(
        `SELECT order_approval_required FROM restaurant_settings WHERE restaurant_id = ?`,
        [ctx.restaurantId]
      );

      const approvalRequired = settings ? settings.order_approval_required === 1 : true;
      const initialStatus = approvalRequired ? "awaiting_approval" : "accepted";

      const cart = await tx.queryOne<{ id: string }>(
        `SELECT id FROM shared_carts WHERE dining_session_id = ?`,
        [ctx.diningSessionId]
      );

      if (!cart) {
        return { error: jsonError(404, "CART_NOT_FOUND", "Table cart not found.") };
      }

      const cartRows = await tx.queryAll<{
        id: string;
        menu_item_id: string;
        variant_id: string | null;
        quantity: number;
        special_instructions: string;
        display_name: string;
        item_price_paise: number;
        item_price_source: string;
        item_portion: string | null;
        item_available: number;
        variant_name: string | null;
        variant_portion: string | null;
        variant_price_paise: number | null;
        variant_price_source: string | null;
        variant_available: number | null;
      }>(
        `SELECT ci.id, ci.menu_item_id, ci.variant_id, ci.quantity, ci.special_instructions,
                mi.display_name, mi.price_paise AS item_price_paise, mi.price_source AS item_price_source,
                mi.portion_size AS item_portion, mi.is_available AS item_available,
                mv.name AS variant_name, mv.portion_size AS variant_portion,
                mv.price_paise AS variant_price_paise, mv.price_source AS variant_price_source,
                mv.is_available AS variant_available
         FROM cart_items ci
         JOIN menu_items mi ON mi.id = ci.menu_item_id
         LEFT JOIN menu_item_variants mv ON mv.id = ci.variant_id
         WHERE ci.cart_id = ?`,
        [cart.id]
      );

      if (cartRows.length === 0) {
        return {
          error: jsonError(400, "EMPTY_CART", "Your shared table cart is empty. Add items before sending an order."),
        };
      }

      const unavailable = cartRows.filter(
        (r) => r.item_available !== 1 || (r.variant_id && r.variant_available !== 1)
      );
      if (unavailable.length > 0) {
        return {
          error: jsonError(
            409,
            "ITEMS_UNAVAILABLE",
            `Remove unavailable items before submitting: ${unavailable.map((u) => u.display_name).join(", ")}.`
          ),
        };
      }

      const roundRow = await tx.queryOne<{ max_round: number }>(
        `SELECT COALESCE(MAX(round_number), 0) AS max_round FROM orders WHERE dining_session_id = ?`,
        [ctx.diningSessionId]
      );

      const roundNumber = (roundRow?.max_round ?? 0) + 1;
      const orderId = generateId("ord");

      await tx.execute(
        `INSERT INTO orders (
          id, restaurant_id, dining_session_id, round_number, status, submitted_by_member_id, idempotency_key,
          approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          ctx.restaurantId,
          ctx.diningSessionId,
          roundNumber,
          initialStatus,
          ctx.memberId,
          idempotencyKey,
          approvalRequired ? null : new Date().toISOString(),
        ]
      );

      for (const row of cartRows) {
        const unitPrice =
          row.variant_id && row.variant_price_paise != null ? row.variant_price_paise : row.item_price_paise;
        const priceSource = row.variant_price_source ?? row.item_price_source;
        const portion = row.variant_portion ?? row.item_portion;
        await tx.execute(
          `INSERT INTO order_items (
            id, restaurant_id, order_id, menu_item_id, variant_id,
            item_name_snapshot, variant_name_snapshot, portion_snapshot,
            unit_price_paise, price_source_snapshot, quantity, special_instructions, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateId("oi"),
            ctx.restaurantId,
            orderId,
            row.menu_item_id,
            row.variant_id,
            row.display_name,
            row.variant_name,
            portion,
            unitPrice,
            priceSource,
            row.quantity,
            row.special_instructions,
            initialStatus,
          ]
        );
      }

      await tx.execute(`DELETE FROM cart_items WHERE cart_id = ?`, [cart.id]);
      await tx.execute(
        `UPDATE shared_carts SET version = version + 1, updated_at = datetime('now') WHERE id = ?`,
        [cart.id]
      );

      await tx.execute(
        `UPDATE dining_sessions SET status = 'open' WHERE id = ? AND status = 'final_bill_requested'`,
        [ctx.diningSessionId]
      );
      await tx.execute(
        `UPDATE bills SET status = 'open' WHERE dining_session_id = ? AND status = 'final_requested'`,
        [ctx.diningSessionId]
      );

      if (!approvalRequired) {
        await recalculateSessionBill(tx, ctx.diningSessionId);
      }

      await writeAuditLog(tx, {
        restaurantId: ctx.restaurantId,
        actorType: "customer",
        actorId: ctx.memberId,
        action: "order.submitted",
        entityType: "order",
        entityId: orderId,
        metadata: { roundNumber, itemCount: cartRows.length, approvalRequired },
      });

      const snapshot = await getCustomerSessionSnapshot(tx, ctx.diningSessionId, ctx.memberId);
      const responsePayload = {
        orderId,
        roundNumber,
        status: initialStatus,
        snapshot,
      };

      await tx.execute(
        `INSERT INTO idempotency_keys (key, scope, response_json) VALUES (?, ?, ?)`,
        [idempotencyKey, `order:${ctx.diningSessionId}`, JSON.stringify(responsePayload)]
      );

      return { payload: responsePayload };
    });

    if ("error" in txResult && txResult.error) {
      return txResult.error;
    }
    if ("replay" in txResult && txResult.replay) {
      return jsonOk(txResult.replay);
    }

    publishRealtimeEvent({
      type: "order_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });
    publishRealtimeEvent({
      type: "cart_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });
    publishRealtimeEvent({
      type: "bill_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    return jsonOk(txResult.payload, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleCustomerCancellationCreate(request: Request) {
  try {
    const ctx = await requireActiveCustomer(false);
    const body = await request.json().catch(() => null);
    const parsed = CancellationRequestCreateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Please select a valid quantity and cancellation reason.");
    }

    const { orderItemId, requestedQuantity, reasonCode, reasonNote } = parsed.data;

    const result = await withTransaction(async (tx) => {
      const item = await tx.queryOne<{
        id: string;
        order_id: string;
        quantity: number;
        cancelled_quantity: number;
        status: string;
        order_status: string;
        item_name_snapshot: string;
      }>(
        `SELECT oi.*, o.dining_session_id, o.status AS order_status
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE oi.id = ? AND o.dining_session_id = ?`,
        [orderItemId, ctx.diningSessionId]
      );

      if (!item) {
        return { error: jsonError(404, "ORDER_ITEM_NOT_FOUND", "Order item not found for this table.") };
      }

      if (["rejected", "cancelled"].includes(item.status)) {
        return { error: jsonError(409, "ALREADY_CANCELLED", "This item is already rejected or cancelled.") };
      }

      const pendingQtyRow = await tx.queryOne<{ pending_qty: number }>(
        `SELECT COALESCE(SUM(requested_quantity), 0) AS pending_qty
         FROM cancellation_requests
         WHERE order_item_id = ? AND status = 'pending'`,
        [orderItemId]
      );

      const remaining = item.quantity - item.cancelled_quantity - (pendingQtyRow?.pending_qty ?? 0);
      if (requestedQuantity > remaining) {
        return {
          error: jsonError(
            409,
            "EXCEEDS_REMAINING_QUANTITY",
            `Only ${Math.max(0, remaining)} of ${item.item_name_snapshot} can be requested for cancellation.`
          ),
        };
      }

      const requestId = generateId("can");
      await tx.execute(
        `INSERT INTO cancellation_requests (
          id, restaurant_id, dining_session_id, order_id, order_item_id,
          requested_quantity, reason_code, reason_note, status,
          initiated_by_type, initiated_by_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'customer', ?)`,
        [
          requestId,
          ctx.restaurantId,
          ctx.diningSessionId,
          item.order_id,
          item.id,
          requestedQuantity,
          reasonCode,
          reasonNote,
          ctx.memberId,
        ]
      );

      await writeAuditLog(tx, {
        restaurantId: ctx.restaurantId,
        actorType: "customer",
        actorId: ctx.memberId,
        action: "cancellation.requested",
        entityType: "cancellation_request",
        entityId: requestId,
        metadata: {
          orderItemId,
          requestedQuantity,
          reasonCode,
        },
      });

      return { requestId };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "cancellation_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    return jsonOk({ cancellationRequestId: result.requestId, status: "pending" }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleAssistanceCreate(request: Request) {
  try {
    const ctx = await requireActiveCustomer(true);
    const ip = getClientIp(request);
    const rate = checkRateLimit(`assist:${ctx.diningSessionId}:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      return jsonError(
        429,
        "RATE_LIMITED",
        `Please wait ${rate.retryAfterSeconds}s before sending another request.`
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = AssistanceCreateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Please select a valid assistance option.");
    }

    const { catalogueItemId, requestCode, quantity, customNote } = parsed.data;

    const result = await withTransaction(async (tx) => {
      let label = "Custom request";
      let resolvedCatalogueId: string | null = null;
      let resolvedQty = quantity;

      if (requestCode !== "custom") {
        const cat = await tx.queryOne<{
          id: string;
          code: string;
          label: string;
          supports_quantity: number;
          max_quantity: number;
        }>(
          `SELECT * FROM assistance_catalogue
           WHERE restaurant_id = ? AND is_enabled = 1 AND (id = ? OR code = ?)
           LIMIT 1`,
          [ctx.restaurantId, catalogueItemId ?? "", requestCode]
        );

        if (!cat) {
          return {
            error: jsonError(404, "ASSISTANCE_UNAVAILABLE", "This assistance option is currently unavailable."),
          };
        }

        resolvedCatalogueId = cat.id;
        label = cat.label;
        resolvedQty = cat.supports_quantity === 1 ? Math.min(cat.max_quantity, Math.max(1, quantity)) : 1;

        if (cat.code === "something_else" && !customNote.trim()) {
          return {
            error: jsonError(400, "NOTE_REQUIRED", "Please enter a brief note describing what you need."),
          };
        }

        if (cat.code !== "something_else") {
          const duplicate = await tx.queryOne<{ id: string; status: string; quantity: number }>(
            `SELECT id, status, quantity FROM service_requests
             WHERE dining_session_id = ? AND request_code = ?
               AND status IN ('requested', 'acknowledged', 'in_progress')
               AND custom_note = ?
             LIMIT 1`,
            [ctx.diningSessionId, cat.code, customNote]
          );

          if (duplicate) {
            if (cat.supports_quantity === 1 && duplicate.quantity !== resolvedQty) {
              const updatedQty = Math.min(cat.max_quantity, duplicate.quantity + resolvedQty);
              await tx.execute(`UPDATE service_requests SET quantity = ? WHERE id = ?`, [
                updatedQty,
                duplicate.id,
              ]);
              return { requestId: duplicate.id, mergedQuantity: updatedQty, status: duplicate.status };
            }
            return {
              error: jsonError(
                409,
                "DUPLICATE_REQUEST",
                `${cat.label} is already pending with staff (${duplicate.status.replace("_", " ")}).`
              ),
            };
          }
        }
      } else if (!customNote.trim()) {
        return {
          error: jsonError(400, "NOTE_REQUIRED", "Please write what you need for your custom request."),
        };
      }

      const requestId = generateId("req");
      await tx.execute(
        `INSERT INTO service_requests (
          id, restaurant_id, dining_session_id, table_id, catalogue_item_id,
          request_code, request_label, quantity, custom_note, status, requested_by_member_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?)`,
        [
          requestId,
          ctx.restaurantId,
          ctx.diningSessionId,
          ctx.tableId,
          resolvedCatalogueId,
          requestCode,
          label,
          resolvedQty,
          customNote,
          ctx.memberId,
        ]
      );

      await writeAuditLog(tx, {
        restaurantId: ctx.restaurantId,
        actorType: "customer",
        actorId: ctx.memberId,
        action: "assistance.requested",
        entityType: "service_request",
        entityId: requestId,
        metadata: { requestCode, quantity: resolvedQty },
      });

      return { requestId, status: "requested" };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "assistance_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleAssistanceWithdraw(id: string) {
  try {
    const ctx = await requireActiveCustomer(true);

    const result = await withTransaction(async (tx) => {
      const reqRow = await tx.queryOne<{ id: string; status: string; request_label: string }>(
        `SELECT id, status, request_label FROM service_requests
         WHERE id = ? AND dining_session_id = ?`,
        [id, ctx.diningSessionId]
      );

      if (!reqRow) {
        return { error: jsonError(404, "REQUEST_NOT_FOUND", "Assistance request not found.") };
      }
      if (reqRow.status !== "requested") {
        return {
          error: jsonError(
            409,
            "CANNOT_WITHDRAW",
            `Cannot withdraw ${reqRow.request_label} because staff have already marked it ${reqRow.status.replace("_", " ")}.`
          ),
        };
      }

      await tx.execute(
        `UPDATE service_requests SET status = 'cancelled', cancelled_at = datetime('now') WHERE id = ?`,
        [id]
      );

      await writeAuditLog(tx, {
        restaurantId: ctx.restaurantId,
        actorType: "customer",
        actorId: ctx.memberId,
        action: "assistance.withdrawn",
        entityType: "service_request",
        entityId: id,
      });

      return { cancelled: true };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "assistance_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleBillRequestFinal(request: Request) {
  try {
    const ctx = await requireActiveCustomer(false);
    const body = await request.json().catch(() => ({}));
    const mode = body?.mode === "printed" ? "printed" : "final";

    const result = await withTransaction(async (tx) => {
      const pendingOrders = await tx.queryOne<{ c: number }>(
        `SELECT COUNT(*) AS c FROM orders WHERE dining_session_id = ? AND status = 'awaiting_approval'`,
        [ctx.diningSessionId]
      );
      const pendingCount = pendingOrders?.c ?? 0;

      if (mode === "final" && pendingCount > 0 && !body?.acknowledgePendingOrders) {
        return {
          error: jsonError(
            409,
            "PENDING_ORDERS_EXIST",
            "You still have orders awaiting kitchen approval. Confirm if you still want to request your final bill.",
            { pendingOrderCount: pendingCount }
          ),
        };
      }

      if (mode === "final") {
        await tx.execute(
          `UPDATE dining_sessions
           SET status = 'final_bill_requested',
               final_bill_requested_at = COALESCE(final_bill_requested_at, datetime('now'))
           WHERE id = ? AND status = 'open'`,
          [ctx.diningSessionId]
        );

        await tx.execute(
          `UPDATE bills
           SET status = 'final_requested', updated_at = datetime('now')
           WHERE dining_session_id = ? AND status = 'open'`,
          [ctx.diningSessionId]
        );
      }

      const code = mode === "printed" ? "request_printed_bill" : "request_final_bill";
      const label = mode === "printed" ? "Request printed bill" : "Request final bill (counter)";
      const existingReq = await tx.queryOne<{ id: string }>(
        `SELECT id FROM service_requests
         WHERE dining_session_id = ? AND request_code = ? AND status IN ('requested', 'acknowledged', 'in_progress')
         LIMIT 1`,
        [ctx.diningSessionId, code]
      );

      if (!existingReq) {
        await tx.execute(
          `INSERT INTO service_requests (
            id, restaurant_id, dining_session_id, table_id, request_code, request_label,
            quantity, custom_note, status, requested_by_member_id
          ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, 'requested', ?)`,
          [
            generateId("req"),
            ctx.restaurantId,
            ctx.diningSessionId,
            ctx.tableId,
            code,
            label,
            pendingCount > 0 ? "Note: pending unapproved order exists" : "",
            ctx.memberId,
          ]
        );
      }

      await writeAuditLog(tx, {
        restaurantId: ctx.restaurantId,
        actorType: "customer",
        actorId: ctx.memberId,
        action: mode === "printed" ? "bill.printed_requested" : "bill.final_requested",
        entityType: "dining_session",
        entityId: ctx.diningSessionId,
      });

      return { requested: true, mode, pendingOrderCount: pendingCount };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "bill_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });
    publishRealtimeEvent({
      type: "session_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });
    publishRealtimeEvent({
      type: "assistance_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
