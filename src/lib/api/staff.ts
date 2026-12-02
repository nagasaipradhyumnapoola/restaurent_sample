import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getDb, withTransaction } from "@/lib/db";
import {
  cookieOptions,
  createStaffCookieValue,
  requireStaffPermission,
  STAFF_COOKIE_NAME,
} from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { recalculateSessionBill } from "@/lib/billing";
import { generateId, generateToken, verifyPassword } from "@/lib/crypto";
import { getClientIp, handleApiError, jsonError, jsonOk } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime";
import { getStaffDashboardSnapshot } from "@/lib/services/table-state";
import { CancellationRequestCreateSchema, StaffLoginSchema } from "@/lib/validation";

export async function handleStaffLogin(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`staff-login:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      return jsonError(429, "RATE_LIMITED", "Too many login attempts. Please wait a minute.");
    }

    const body = await request.json().catch(() => null);
    const parsed = StaffLoginSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Username and password are required.");
    }

    const db = await getDb();
    const staff = await db.queryOne<{
      id: string;
      restaurant_id: string;
      username: string;
      display_name: string;
      password_hash: string;
      is_active: number;
      role_name: string;
      role_display_name: string;
    }>(
      `SELECT sa.id, sa.restaurant_id, sa.username, sa.display_name, sa.password_hash, sa.is_active,
              r.name AS role_name, r.display_name AS role_display_name
       FROM staff_accounts sa
       JOIN roles r ON r.id = sa.role_id
       WHERE sa.username = ?`,
      [parsed.data.username]
    );

    if (!staff || staff.is_active !== 1 || !verifyPassword(parsed.data.password, staff.password_hash)) {
      return jsonError(401, "INVALID_CREDENTIALS", "Invalid staff username or password.");
    }

    const cookieVal = createStaffCookieValue({
      staffId: staff.id,
      restaurantId: staff.restaurant_id,
      roleName: staff.role_name,
      issuedAt: new Date().toISOString(),
    });

    const response = NextResponse.json({
      authenticated: true,
      staff: {
        id: staff.id,
        username: staff.username,
        displayName: staff.display_name,
        roleName: staff.role_name,
        roleDisplayName: staff.role_display_name,
      },
    });
    response.cookies.set(STAFF_COOKIE_NAME, cookieVal, cookieOptions(request));
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleStaffLogout() {
  const response = NextResponse.json({ loggedOut: true });
  response.cookies.delete(STAFF_COOKIE_NAME);
  return response;
}

export async function handleStaffDashboard() {
  try {
    const staff = await requireStaffPermission();
    const db = await getDb();
    const snapshot = await getStaffDashboardSnapshot(db, staff.restaurantId);
    return jsonOk({
      staff: {
        id: staff.staffId,
        username: staff.username,
        displayName: staff.displayName,
        roleName: staff.roleName,
        roleDisplayName: staff.roleDisplayName,
        permissions: Array.from(staff.permissions),
      },
      ...snapshot,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleStaffSessions(request: Request) {
  try {
    const staff = await requireStaffPermission("session:manage");
    const body = await request.json().catch(() => null);
    const action = body?.action as string | undefined;
    const tableId = body?.tableId as string | undefined;
    const sessionId = body?.sessionId as string | undefined;

    if (!action || !["open", "close", "reopen"].includes(action)) {
      return jsonError(400, "INVALID_ACTION", "Action must be open, close, or reopen.");
    }

    let affectedSessionId: string | undefined;

    const result = await withTransaction(async (tx) => {
      if (action === "open") {
        if (!tableId) {
          return { error: jsonError(400, "TABLE_REQUIRED", "tableId is required to open a session.") };
        }
        const table = await tx.queryOne<{
          id: string;
          branch_id: string;
          table_number: number;
          display_label: string;
        }>(`SELECT * FROM tables WHERE id = ? AND restaurant_id = ?`, [tableId, staff.restaurantId]);

        if (!table) {
          return { error: jsonError(404, "TABLE_NOT_FOUND", "Table not found.") };
        }

        const existing = await tx.queryOne<{ id: string; status: string }>(
          `SELECT id, status FROM dining_sessions WHERE table_id = ? AND status IN ('open', 'final_bill_requested', 'settled')`,
          [tableId]
        );

        if (existing) {
          return {
            error: jsonError(
              409,
              "SESSION_ALREADY_OPEN",
              `${table.display_label} already has an active session (${existing.status}).`
            ),
          };
        }

        const settings = await tx.queryOne<{ tax_rate_bps: number; tax_inclusive: number }>(
          `SELECT tax_rate_bps, tax_inclusive FROM restaurant_settings WHERE restaurant_id = ?`,
          [staff.restaurantId]
        );

        const newSessionId = generateId("sess");
        affectedSessionId = newSessionId;
        await tx.execute(
          `INSERT INTO dining_sessions (
            id, restaurant_id, branch_id, table_id, status, join_secret, opened_by_staff_id
          ) VALUES (?, ?, ?, ?, 'open', ?, ?)`,
          [newSessionId, staff.restaurantId, table.branch_id, table.id, generateId("sec"), staff.staffId]
        );

        await tx.execute(
          `INSERT INTO shared_carts (id, restaurant_id, dining_session_id, version) VALUES (?, ?, ?, 1)`,
          [generateId("cart"), staff.restaurantId, newSessionId]
        );

        const billCount =
          (
            await tx.queryOne<{ c: number }>(
              `SELECT COUNT(*) AS c FROM bills WHERE restaurant_id = ?`,
              [staff.restaurantId]
            )
          )?.c ?? 0;
        const billNum = `CF-${1001 + billCount}`;
        await tx.execute(
          `INSERT INTO bills (id, restaurant_id, dining_session_id, bill_number, status, tax_rate_bps, tax_inclusive)
           VALUES (?, ?, ?, ?, 'open', ?, ?)`,
          [
            generateId("bill"),
            staff.restaurantId,
            newSessionId,
            billNum,
            settings?.tax_rate_bps ?? 500,
            settings?.tax_inclusive ?? 0,
          ]
        );

        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "session.opened",
          entityType: "dining_session",
          entityId: newSessionId,
          metadata: { tableId: table.id, tableNumber: table.table_number },
        });

        return { sessionId: newSessionId, status: "open" };
      }

      if (action === "close") {
        if (!sessionId) {
          return { error: jsonError(400, "SESSION_REQUIRED", "sessionId is required to close a session.") };
        }
        const session = await tx.queryOne<{ id: string; status: string }>(
          `SELECT * FROM dining_sessions WHERE id = ? AND restaurant_id = ?`,
          [sessionId, staff.restaurantId]
        );

        if (!session) {
          return { error: jsonError(404, "SESSION_NOT_FOUND", "Dining session not found.") };
        }
        if (session.status === "closed") {
          return { sessionId, status: "closed" };
        }

        const bill = await tx.queryOne<{ status: string; total_paise: number }>(
          `SELECT status, total_paise FROM bills WHERE dining_session_id = ?`,
          [sessionId]
        );

        if (bill && bill.total_paise > 0 && bill.status !== "settled" && !body?.forceClose) {
          return {
            error: jsonError(
              409,
              "BILL_UNSETTLED",
              "Record counter settlement before closing a session with a non-zero bill."
            ),
          };
        }

        affectedSessionId = sessionId;
        await tx.execute(
          `UPDATE dining_sessions
           SET status = 'closed', closed_by_staff_id = ?, closed_at = datetime('now')
           WHERE id = ?`,
          [staff.staffId, sessionId]
        );

        await tx.execute(
          `UPDATE dining_session_members SET revoked_at = datetime('now') WHERE dining_session_id = ? AND revoked_at IS NULL`,
          [sessionId]
        );

        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "session.closed",
          entityType: "dining_session",
          entityId: sessionId,
        });

        return { sessionId, status: "closed" };
      }

      if (!sessionId) {
        return { error: jsonError(400, "SESSION_REQUIRED", "sessionId is required to reopen.") };
      }
      const session = await tx.queryOne<{ id: string; status: string }>(
        `SELECT * FROM dining_sessions WHERE id = ? AND restaurant_id = ?`,
        [sessionId, staff.restaurantId]
      );

      if (!session || session.status === "closed") {
        return {
          error: jsonError(
            409,
            "CANNOT_REOPEN_CLOSED",
            "A closed session cannot be reopened. Open a fresh dining session instead."
          ),
        };
      }

      affectedSessionId = sessionId;
      await tx.execute(
        `UPDATE dining_sessions
         SET status = 'open', reopened_count = reopened_count + 1
         WHERE id = ?`,
        [sessionId]
      );
      await tx.execute(
        `UPDATE bills SET status = 'open', updated_at = datetime('now') WHERE dining_session_id = ? AND status != 'settled'`,
        [sessionId]
      );

      await writeAuditLog(tx, {
        restaurantId: staff.restaurantId,
        actorType: "staff",
        actorId: staff.staffId,
        action: "session.reopened",
        entityType: "dining_session",
        entityId: sessionId,
      });

      return { sessionId, status: "open" };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "session_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: affectedSessionId,
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

const ACTION_PERMISSION_MAP: Record<string, string> = {
  accept: "order:approve",
  reject: "order:approve",
  preparing: "order:prepare",
  ready_to_serve: "order:prepare",
  served: "order:serve",
};

const ACTION_TO_STATUS: Record<string, string> = {
  accept: "accepted",
  reject: "rejected",
  preparing: "preparing",
  ready_to_serve: "ready_to_serve",
  served: "served",
};

export async function handleStaffOrderAction(request: Request, id: string) {
  try {
    const body = await request.json().catch(() => null);
    const action = body?.action as string | undefined;
    const rejectionReason = (body?.rejectionReason as string | undefined)?.trim() ?? "";

    if (!action || !ACTION_PERMISSION_MAP[action]) {
      return jsonError(400, "INVALID_ACTION", "Unsupported order action.");
    }

    const staff = await requireStaffPermission(ACTION_PERMISSION_MAP[action]);

    if (action === "reject" && !rejectionReason) {
      return jsonError(400, "REASON_REQUIRED", "Please provide an explanation when rejecting an order.");
    }

    const result = await withTransaction(async (tx) => {
      const order = await tx.queryOne<{ id: string; dining_session_id: string; status: string }>(
        `SELECT * FROM orders WHERE id = ? AND restaurant_id = ?`,
        [id, staff.restaurantId]
      );

      if (!order) {
        return { error: jsonError(404, "ORDER_NOT_FOUND", "Order not found.") };
      }

      const nextStatus = ACTION_TO_STATUS[action];

      const validFrom: Record<string, string[]> = {
        accepted: ["awaiting_approval"],
        rejected: ["awaiting_approval"],
        preparing: ["accepted"],
        ready_to_serve: ["accepted", "preparing"],
        served: ["ready_to_serve"],
      };

      if (!validFrom[nextStatus]?.includes(order.status)) {
        return {
          error: jsonError(
            409,
            "INVALID_TRANSITION",
            `Cannot move order from ${order.status} to ${nextStatus}.`
          ),
        };
      }

      if (nextStatus === "accepted") {
        const orderItems = await tx.queryAll<{
          id: string;
          menu_item_id: string;
          variant_id: string | null;
        }>(`SELECT id, menu_item_id, variant_id FROM order_items WHERE order_id = ?`, [order.id]);

        for (const oi of orderItems) {
          if (oi.variant_id) {
            const v = await tx.queryOne<{ price_paise: number }>(
              `SELECT price_paise FROM menu_item_variants WHERE id = ?`,
              [oi.variant_id]
            );
            if (v) {
              await tx.execute(`UPDATE order_items SET unit_price_paise = ? WHERE id = ?`, [
                v.price_paise,
                oi.id,
              ]);
            }
          } else {
            const m = await tx.queryOne<{ price_paise: number }>(
              `SELECT price_paise FROM menu_items WHERE id = ?`,
              [oi.menu_item_id]
            );
            if (m) {
              await tx.execute(`UPDATE order_items SET unit_price_paise = ? WHERE id = ?`, [
                m.price_paise,
                oi.id,
              ]);
            }
          }
        }

        await tx.execute(
          `UPDATE orders
           SET status = 'accepted', approved_by_staff_id = ?, approved_at = datetime('now'), updated_at = datetime('now')
           WHERE id = ?`,
          [staff.staffId, order.id]
        );
      } else if (nextStatus === "rejected") {
        await tx.execute(
          `UPDATE orders
           SET status = 'rejected', rejection_reason = ?, approved_by_staff_id = ?, updated_at = datetime('now')
           WHERE id = ?`,
          [rejectionReason, staff.staffId, order.id]
        );
      } else {
        await tx.execute(`UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?`, [
          nextStatus,
          order.id,
        ]);
      }

      await tx.execute(
        `UPDATE order_items
         SET status = ?, updated_at = datetime('now')
         WHERE order_id = ? AND status NOT IN ('cancelled', 'rejected')`,
        [nextStatus, order.id]
      );

      await recalculateSessionBill(tx, order.dining_session_id);

      await writeAuditLog(tx, {
        restaurantId: staff.restaurantId,
        actorType: "staff",
        actorId: staff.staffId,
        action: `order.${action}`,
        entityType: "order",
        entityId: order.id,
        metadata: action === "reject" ? { rejectionReason } : undefined,
      });

      return { orderId: order.id, diningSessionId: order.dining_session_id, status: nextStatus };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "order_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: result.diningSessionId,
    });
    publishRealtimeEvent({
      type: "bill_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: result.diningSessionId,
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleStaffAssistedOrder(request: Request) {
  try {
    const staff = await requireStaffPermission("order:assisted");
    const body = await request.json().catch(() => null);
    const diningSessionId = body?.diningSessionId as string | undefined;
    const items = body?.items as Array<{
      menuItemId: string;
      variantId?: string | null;
      quantity: number;
      specialInstructions?: string;
    }>;

    if (!diningSessionId || !Array.isArray(items) || items.length === 0) {
      return jsonError(400, "VALIDATION_ERROR", "Select a dining session and at least one dish.");
    }

    const canAutoApprove = staff.permissions.has("order:approve");

    const result = await withTransaction(async (tx) => {
      const session = await tx.queryOne<{ id: string; status: string }>(
        `SELECT id, status FROM dining_sessions WHERE id = ? AND restaurant_id = ?`,
        [diningSessionId, staff.restaurantId]
      );

      if (!session || session.status === "closed" || session.status === "settled") {
        return {
          error: jsonError(409, "SESSION_UNAVAILABLE", "Selected table does not have an open session."),
        };
      }

      const roundRow = await tx.queryOne<{ max_round: number }>(
        `SELECT COALESCE(MAX(round_number), 0) AS max_round FROM orders WHERE dining_session_id = ?`,
        [diningSessionId]
      );

      const roundNumber = (roundRow?.max_round ?? 0) + 1;
      const orderId = generateId("ord");
      const status = canAutoApprove ? "accepted" : "awaiting_approval";

      await tx.execute(
        `INSERT INTO orders (
          id, restaurant_id, dining_session_id, round_number, status, submitted_by_staff_id,
          approved_by_staff_id, approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          staff.restaurantId,
          diningSessionId,
          roundNumber,
          status,
          staff.staffId,
          canAutoApprove ? staff.staffId : null,
          canAutoApprove ? new Date().toISOString() : null,
        ]
      );

      for (const reqItem of items) {
        const mi = await tx.queryOne<{
          id: string;
          display_name: string;
          price_paise: number;
          price_source: string;
          portion_size: string | null;
          is_available: number;
        }>(`SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?`, [
          reqItem.menuItemId,
          staff.restaurantId,
        ]);

        if (!mi || mi.is_available !== 1) {
          throw new Error(`Item unavailable: ${reqItem.menuItemId}`);
        }

        let unitPrice = mi.price_paise;
        let priceSource = mi.price_source;
        let portion = mi.portion_size;
        let variantName: string | null = null;
        let variantId: string | null = reqItem.variantId ?? null;

        if (variantId) {
          const mv = await tx.queryOne<{
            id: string;
            name: string;
            portion_size: string | null;
            price_paise: number;
            price_source: string;
          }>(`SELECT * FROM menu_item_variants WHERE id = ? AND menu_item_id = ?`, [variantId, mi.id]);
          if (mv) {
            unitPrice = mv.price_paise;
            priceSource = mv.price_source;
            portion = mv.portion_size;
            variantName = mv.name;
          } else {
            variantId = null;
          }
        }

        await tx.execute(
          `INSERT INTO order_items (
            id, restaurant_id, order_id, menu_item_id, variant_id,
            item_name_snapshot, variant_name_snapshot, portion_snapshot,
            unit_price_paise, price_source_snapshot, quantity, special_instructions, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateId("oi"),
            staff.restaurantId,
            orderId,
            mi.id,
            variantId,
            mi.display_name,
            variantName,
            portion,
            unitPrice,
            priceSource,
            Math.max(1, Math.min(20, Math.floor(reqItem.quantity))),
            reqItem.specialInstructions ?? "",
            status,
          ]
        );
      }

      if (canAutoApprove) {
        await recalculateSessionBill(tx, diningSessionId);
      }

      await writeAuditLog(tx, {
        restaurantId: staff.restaurantId,
        actorType: "staff",
        actorId: staff.staffId,
        action: "order.assisted_created",
        entityType: "order",
        entityId: orderId,
        metadata: { diningSessionId, roundNumber, status },
      });

      return { orderId, roundNumber, status };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "order_updated",
      restaurantId: staff.restaurantId,
      diningSessionId,
    });
    publishRealtimeEvent({
      type: "bill_updated",
      restaurantId: staff.restaurantId,
      diningSessionId,
    });

    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleStaffCancellationRequest(request: Request) {
  try {
    const staff = await requireStaffPermission("cancellation:request");
    const body = await request.json().catch(() => null);
    const parsed = CancellationRequestCreateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Please select a valid quantity and reason.");
    }

    const { orderItemId, requestedQuantity, reasonCode, reasonNote } = parsed.data;

    const result = await withTransaction(async (tx) => {
      const item = await tx.queryOne<{
        id: string;
        order_id: string;
        dining_session_id: string;
        quantity: number;
        cancelled_quantity: number;
        status: string;
        item_name_snapshot: string;
      }>(
        `SELECT oi.*, o.dining_session_id
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE oi.id = ? AND oi.restaurant_id = ?`,
        [orderItemId, staff.restaurantId]
      );

      if (!item) {
        return { error: jsonError(404, "ITEM_NOT_FOUND", "Order item not found.") };
      }
      if (["rejected", "cancelled"].includes(item.status)) {
        return { error: jsonError(409, "ALREADY_CANCELLED", "Item is already cancelled or rejected.") };
      }

      const pending = await tx.queryOne<{ pending_qty: number }>(
        `SELECT COALESCE(SUM(requested_quantity), 0) AS pending_qty
         FROM cancellation_requests WHERE order_item_id = ? AND status = 'pending'`,
        [orderItemId]
      );

      const remaining = item.quantity - item.cancelled_quantity - (pending?.pending_qty ?? 0);
      if (requestedQuantity > remaining) {
        return {
          error: jsonError(
            409,
            "EXCEEDS_REMAINING",
            `Only ${Math.max(0, remaining)} of ${item.item_name_snapshot} can be cancelled.`
          ),
        };
      }

      const reqId = generateId("can");
      await tx.execute(
        `INSERT INTO cancellation_requests (
          id, restaurant_id, dining_session_id, order_id, order_item_id,
          requested_quantity, reason_code, reason_note, status,
          initiated_by_type, initiated_by_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'staff', ?)`,
        [
          reqId,
          staff.restaurantId,
          item.dining_session_id,
          item.order_id,
          item.id,
          requestedQuantity,
          reasonCode,
          reasonNote,
          staff.staffId,
        ]
      );

      await writeAuditLog(tx, {
        restaurantId: staff.restaurantId,
        actorType: "staff",
        actorId: staff.staffId,
        action: "cancellation.staff_requested",
        entityType: "cancellation_request",
        entityId: reqId,
        metadata: { orderItemId, requestedQuantity, reasonCode },
      });

      return { cancellationRequestId: reqId, diningSessionId: item.dining_session_id };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "cancellation_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: result.diningSessionId,
    });

    return jsonOk({ cancellationRequestId: result.cancellationRequestId, status: "pending" }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleStaffCancellationDecision(request: Request, id: string) {
  try {
    const staff = await requireStaffPermission("cancellation:decide");
    const body = await request.json().catch(() => null);
    const decision = body?.decision as "approved" | "rejected" | undefined;
    const decisionNote = (body?.decisionNote as string | undefined)?.trim() ?? "";

    if (!decision || !["approved", "rejected"].includes(decision)) {
      return jsonError(400, "INVALID_DECISION", "Decision must be approved or rejected.");
    }
    if (decision === "rejected" && !decisionNote) {
      return jsonError(400, "NOTE_REQUIRED", "Please explain why the cancellation request was rejected.");
    }

    const result = await withTransaction(async (tx) => {
      const reqRow = await tx.queryOne<{
        id: string;
        dining_session_id: string;
        order_id: string;
        order_item_id: string;
        requested_quantity: number;
        status: string;
      }>(`SELECT * FROM cancellation_requests WHERE id = ? AND restaurant_id = ?`, [
        id,
        staff.restaurantId,
      ]);

      if (!reqRow) {
        return { error: jsonError(404, "NOT_FOUND", "Cancellation request not found.") };
      }
      if (reqRow.status !== "pending") {
        return {
          error: jsonError(409, "ALREADY_DECIDED", "This cancellation request has already been processed."),
        };
      }

      await tx.execute(
        `UPDATE cancellation_requests
         SET status = ?, reviewed_by_staff_id = ?, decision_note = ?, reviewed_at = datetime('now')
         WHERE id = ?`,
        [decision, staff.staffId, decisionNote || null, id]
      );

      if (decision === "approved") {
        const orderItem = (await tx.queryOne<{
          id: string;
          quantity: number;
          cancelled_quantity: number;
          status: string;
        }>(`SELECT * FROM order_items WHERE id = ?`, [reqRow.order_item_id]))!;

        const nextCancelled = Math.min(
          orderItem.quantity,
          orderItem.cancelled_quantity + reqRow.requested_quantity
        );
        const itemFullyCancelled = nextCancelled >= orderItem.quantity;

        await tx.execute(
          `UPDATE order_items
           SET cancelled_quantity = ?,
               status = CASE WHEN ? = 1 THEN 'cancelled' ELSE status END,
               updated_at = datetime('now')
           WHERE id = ?`,
          [nextCancelled, itemFullyCancelled ? 1 : 0, orderItem.id]
        );

        const activeItems = await tx.queryOne<{ c: number }>(
          `SELECT COUNT(*) AS c FROM order_items
           WHERE order_id = ? AND status NOT IN ('cancelled', 'rejected') AND (quantity - cancelled_quantity) > 0`,
          [reqRow.order_id]
        );

        if ((activeItems?.c ?? 0) === 0) {
          await tx.execute(
            `UPDATE orders SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`,
            [reqRow.order_id]
          );
        }

        await recalculateSessionBill(tx, reqRow.dining_session_id);
      }

      await writeAuditLog(tx, {
        restaurantId: staff.restaurantId,
        actorType: "staff",
        actorId: staff.staffId,
        action: `cancellation.${decision}`,
        entityType: "cancellation_request",
        entityId: id,
        metadata: {
          orderItemId: reqRow.order_item_id,
          requestedQuantity: reqRow.requested_quantity,
          decisionNote,
        },
      });

      return { id, status: decision, diningSessionId: reqRow.dining_session_id };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "cancellation_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: result.diningSessionId,
    });
    publishRealtimeEvent({
      type: "order_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: result.diningSessionId,
    });
    publishRealtimeEvent({
      type: "bill_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: result.diningSessionId,
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleStaffAssistanceAction(request: Request, id: string) {
  try {
    const staff = await requireStaffPermission("assistance:handle");
    const body = await request.json().catch(() => null);
    const action = body?.action as "acknowledged" | "in_progress" | "completed" | "cancelled" | undefined;

    if (!action || !["acknowledged", "in_progress", "completed", "cancelled"].includes(action)) {
      return jsonError(400, "INVALID_ACTION", "Unsupported assistance status update.");
    }

    const result = await withTransaction(async (tx) => {
      const row = await tx.queryOne<{ id: string; dining_session_id: string; status: string }>(
        `SELECT * FROM service_requests WHERE id = ? AND restaurant_id = ?`,
        [id, staff.restaurantId]
      );

      if (!row) {
        return { error: jsonError(404, "REQUEST_NOT_FOUND", "Service request not found.") };
      }

      if (action === "acknowledged") {
        await tx.execute(
          `UPDATE service_requests
           SET status = 'acknowledged', acknowledged_by_staff_id = ?, acknowledged_at = datetime('now')
           WHERE id = ?`,
          [staff.staffId, id]
        );
      } else if (action === "in_progress") {
        await tx.execute(
          `UPDATE service_requests
           SET status = 'in_progress',
               acknowledged_by_staff_id = COALESCE(acknowledged_by_staff_id, ?),
               acknowledged_at = COALESCE(acknowledged_at, datetime('now'))
           WHERE id = ?`,
          [staff.staffId, id]
        );
      } else if (action === "completed") {
        await tx.execute(
          `UPDATE service_requests
           SET status = 'completed',
               acknowledged_by_staff_id = COALESCE(acknowledged_by_staff_id, ?),
               acknowledged_at = COALESCE(acknowledged_at, datetime('now')),
               completed_by_staff_id = ?,
               completed_at = datetime('now')
           WHERE id = ?`,
          [staff.staffId, staff.staffId, id]
        );
      } else {
        await tx.execute(
          `UPDATE service_requests SET status = 'cancelled', cancelled_at = datetime('now') WHERE id = ?`,
          [id]
        );
      }

      await writeAuditLog(tx, {
        restaurantId: staff.restaurantId,
        actorType: "staff",
        actorId: staff.staffId,
        action: `assistance.${action}`,
        entityType: "service_request",
        entityId: id,
      });

      return { id, status: action, diningSessionId: row.dining_session_id };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "assistance_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: result.diningSessionId,
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleStaffBillAction(request: Request, sessionId: string) {
  try {
    const staff = await requireStaffPermission("bill:settle");
    const body = await request.json().catch(() => null);
    const action = body?.action as "finalise" | "settle" | "discount" | undefined;

    if (!action || !["finalise", "settle", "discount"].includes(action)) {
      return jsonError(400, "INVALID_ACTION", "Action must be finalise, settle, or discount.");
    }

    const result = await withTransaction(async (tx) => {
      const bill = await tx.queryOne<{ id: string; status: string; total_paise: number }>(
        `SELECT * FROM bills WHERE dining_session_id = ? AND restaurant_id = ?`,
        [sessionId, staff.restaurantId]
      );

      if (!bill) {
        return { error: jsonError(404, "BILL_NOT_FOUND", "Bill not found.") };
      }

      if (action === "discount") {
        const discountPaise = Math.max(0, Math.round(Number(body?.discountPaise ?? 0)));
        await tx.execute(`UPDATE bills SET discount_paise = ? WHERE id = ?`, [discountPaise, bill.id]);
        const totals = await recalculateSessionBill(tx, sessionId);
        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "bill.discount_updated",
          entityType: "bill",
          entityId: bill.id,
          metadata: { discountPaise },
        });
        return { status: bill.status, totals };
      }

      if (action === "finalise") {
        const pendingOrders = await tx.queryOne<{ c: number }>(
          `SELECT COUNT(*) AS c FROM orders WHERE dining_session_id = ? AND status = 'awaiting_approval'`,
          [sessionId]
        );

        if ((pendingOrders?.c ?? 0) > 0) {
          return {
            error: jsonError(
              409,
              "PENDING_ORDERS_EXIST",
              "Approve or reject all awaiting orders before finalising the bill."
            ),
          };
        }

        const totals = await recalculateSessionBill(tx, sessionId);
        await tx.execute(
          `UPDATE bills
           SET status = 'finalised', finalised_by_staff_id = ?, finalised_at = datetime('now'), updated_at = datetime('now')
           WHERE id = ?`,
          [staff.staffId, bill.id]
        );

        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "bill.finalised",
          entityType: "bill",
          entityId: bill.id,
          metadata: { totalPaise: totals.totalPaise },
        });

        return { status: "finalised", totals };
      }

      const paymentMethod = body?.paymentMethod as
        | "cash"
        | "counter_upi"
        | "counter_card"
        | "other_offline"
        | undefined;
      if (
        !paymentMethod ||
        !["cash", "counter_upi", "counter_card", "other_offline"].includes(paymentMethod)
      ) {
        return {
          error: jsonError(
            400,
            "INVALID_PAYMENT_METHOD",
            "Specify counter payment method (cash, counter_upi, counter_card, other_offline)."
          ),
        };
      }

      const totals = await recalculateSessionBill(tx, sessionId);
      const settlementId = generateId("stl");
      const amountPaise =
        typeof body?.amountPaise === "number" ? Math.max(0, Math.round(body.amountPaise)) : totals.totalPaise;

      await tx.execute(
        `INSERT INTO settlement_records (
          id, restaurant_id, bill_id, dining_session_id, payment_method, amount_paise, reference_note, recorded_by_staff_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          settlementId,
          staff.restaurantId,
          bill.id,
          sessionId,
          paymentMethod,
          amountPaise,
          (body?.referenceNote as string | undefined)?.trim() ?? null,
          staff.staffId,
        ]
      );

      await tx.execute(
        `UPDATE bills
         SET status = 'settled', finalised_by_staff_id = COALESCE(finalised_by_staff_id, ?),
             finalised_at = COALESCE(finalised_at, datetime('now')), updated_at = datetime('now')
         WHERE id = ?`,
        [staff.staffId, bill.id]
      );

      await tx.execute(
        `UPDATE dining_sessions
         SET status = 'settled', settled_at = datetime('now')
         WHERE id = ?`,
        [sessionId]
      );

      await tx.execute(
        `UPDATE service_requests
         SET status = 'completed', completed_by_staff_id = ?, completed_at = datetime('now')
         WHERE dining_session_id = ? AND request_code IN ('request_printed_bill', 'request_final_bill')
           AND status IN ('requested', 'acknowledged', 'in_progress')`,
        [staff.staffId, sessionId]
      );

      await writeAuditLog(tx, {
        restaurantId: staff.restaurantId,
        actorType: "staff",
        actorId: staff.staffId,
        action: "bill.settled",
        entityType: "settlement_record",
        entityId: settlementId,
        metadata: { paymentMethod, amountPaise },
      });

      return { status: "settled", settlementId, amountPaise };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "bill_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: sessionId,
    });
    publishRealtimeEvent({
      type: "session_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: sessionId,
    });
    publishRealtimeEvent({
      type: "assistance_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: sessionId,
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleStaffConfig(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const kind = body?.kind as string | undefined;

    if (kind === "menu_availability") {
      const staff = await requireStaffPermission("menu:manage");
      const itemId = body?.itemId as string;
      const isAvailable = Boolean(body?.isAvailable);

      await withTransaction(async (tx) => {
        await tx.execute(
          `UPDATE menu_items SET is_available = ? WHERE id = ? AND restaurant_id = ?`,
          [isAvailable ? 1 : 0, itemId, staff.restaurantId]
        );
        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "menu.availability_updated",
          entityType: "menu_item",
          entityId: itemId,
          metadata: { isAvailable },
        });
      });

      publishRealtimeEvent({ type: "menu_updated", restaurantId: staff.restaurantId });
      return jsonOk({ updated: true });
    }

    if (kind === "assistance_toggle") {
      const staff = await requireStaffPermission("assistance:configure");
      const catalogueId = body?.catalogueId as string;
      const isEnabled = Boolean(body?.isEnabled);

      await withTransaction(async (tx) => {
        await tx.execute(
          `UPDATE assistance_catalogue SET is_enabled = ? WHERE id = ? AND restaurant_id = ?`,
          [isEnabled ? 1 : 0, catalogueId, staff.restaurantId]
        );
        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "assistance.catalogue_toggled",
          entityType: "assistance_catalogue",
          entityId: catalogueId,
          metadata: { isEnabled },
        });
      });

      publishRealtimeEvent({ type: "settings_updated", restaurantId: staff.restaurantId });
      return jsonOk({ updated: true });
    }

    if (kind === "settings_update") {
      const staff = await requireStaffPermission("menu:manage");
      const taxRateBps = Math.max(0, Math.min(2800, Math.round(Number(body?.taxRateBps ?? 500))));
      const taxInclusive = Boolean(body?.taxInclusive);
      const showManagerContact = Boolean(body?.showManagerContact);
      const showBillingContact = Boolean(body?.showBillingContact);
      const requestEscalationMinutes = Math.max(
        1,
        Math.min(60, Math.round(Number(body?.requestEscalationMinutes ?? 5)))
      );

      await withTransaction(async (tx) => {
        await tx.execute(
          `UPDATE restaurant_settings
           SET tax_rate_bps = ?,
               tax_inclusive = ?,
               tax_label = ?,
               show_manager_contact = ?,
               show_billing_contact = ?,
               request_escalation_minutes = ?,
               updated_at = datetime('now')
           WHERE restaurant_id = ?`,
          [
            taxRateBps,
            taxInclusive ? 1 : 0,
            taxRateBps === 0
              ? "Tax Exempt"
              : `GST (${(taxRateBps / 100).toFixed(taxRateBps % 100 === 0 ? 0 : 1)}%)`,
            showManagerContact ? 1 : 0,
            showBillingContact ? 1 : 0,
            requestEscalationMinutes,
            staff.restaurantId,
          ]
        );
        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "settings.updated",
          entityType: "restaurant_settings",
          entityId: staff.restaurantId,
        });
      });

      publishRealtimeEvent({ type: "settings_updated", restaurantId: staff.restaurantId });
      return jsonOk({ updated: true });
    }

    if (kind === "rotate_qr") {
      const staff = await requireStaffPermission("qr:manage");
      const tableId = body?.tableId as string;
      const tableRow = await withTransaction(async (tx) => {
        const tbl = await tx.queryOne<{ table_number: number }>(
          `SELECT table_number FROM tables WHERE id = ? AND restaurant_id = ?`,
          [tableId, staff.restaurantId]
        );
        if (!tbl) return null;

        const newToken = `cf-t${String(tbl.table_number).padStart(2, "0")}-${generateToken(6).toLowerCase()}`;
        await tx.execute(
          `UPDATE qr_identifiers SET token = ?, rotated_at = datetime('now') WHERE table_id = ? AND restaurant_id = ?`,
          [newToken, tableId, staff.restaurantId]
        );

        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "qr.rotated",
          entityType: "table",
          entityId: tableId,
        });
        return { newToken };
      });

      if (!tableRow) {
        return jsonError(404, "TABLE_NOT_FOUND", "Table not found.");
      }
      return jsonOk({ rotated: true, token: tableRow.newToken });
    }

    return jsonError(400, "INVALID_KIND", "Unsupported configuration action.");
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handleStaffQr(request: Request) {
  try {
    const staff = await requireStaffPermission("qr:manage");
    const urlObj = new URL(request.url);
    const origin = urlObj.searchParams.get("origin") || urlObj.origin;

    const db = await getDb();
    const restaurant = (await db.queryOne<{ slug: string; name: string }>(
      `SELECT slug, name FROM restaurants WHERE id = ?`,
      [staff.restaurantId]
    ))!;

    const rows = await db.queryAll<{
      table_id: string;
      table_number: number;
      display_label: string;
      seating_capacity: number;
      token: string;
      rotated_at: string | null;
    }>(
      `SELECT t.id AS table_id, t.table_number, t.display_label, t.seating_capacity,
              qi.token, qi.rotated_at
       FROM tables t
       JOIN qr_identifiers qi ON qi.table_id = t.id AND qi.is_active = 1
       WHERE t.restaurant_id = ? AND t.is_active = 1
       ORDER BY t.table_number ASC`,
      [staff.restaurantId]
    );

    const cards = await Promise.all(
      rows.map(async (row) => {
        const relativePath = `/r/${restaurant.slug}/t/${row.token}`;
        const fullUrl = `${origin}${relativePath}`;
        const svg = await QRCode.toString(fullUrl, {
          type: "svg",
          margin: 1,
          color: {
            dark: "#24231F",
            light: "#FAF8F3",
          },
          width: 240,
        });
        const pngDataUrl = await QRCode.toDataURL(fullUrl, {
          margin: 2,
          color: {
            dark: "#24231F",
            light: "#FFFFFF",
          },
          width: 480,
        });
        return {
          tableId: row.table_id,
          tableNumber: row.table_number,
          displayLabel: row.display_label,
          seatingCapacity: row.seating_capacity,
          token: row.token,
          rotatedAt: row.rotated_at,
          relativePath,
          fullUrl,
          svg,
          pngDataUrl,
        };
      })
    );

    return jsonOk({
      restaurantName: restaurant.name,
      restaurantSlug: restaurant.slug,
      cards,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
