import { withTransaction } from "@/lib/db";
import { requireActiveCustomer } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { generateId } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(request: Request) {
  try {
    const ctx = await requireActiveCustomer(false);
    const body = await request.json().catch(() => ({}));
    const mode = body?.mode === "printed" ? "printed" : "final";

    const result = withTransaction((tx) => {
      const pendingOrders = tx
        .prepare(
          `SELECT COUNT(*) AS c FROM orders WHERE dining_session_id = ? AND status = 'awaiting_approval'`
        )
        .get(ctx.diningSessionId) as { c: number };

      if (mode === "final" && pendingOrders.c > 0 && !body?.acknowledgePendingOrders) {
        return {
          error: jsonError(
            409,
            "PENDING_ORDERS_EXIST",
            "You still have orders awaiting kitchen approval. Confirm if you still want to request your final bill.",
            { pendingOrderCount: pendingOrders.c }
          ),
        };
      }

      if (mode === "final") {
        tx.prepare(
          `UPDATE dining_sessions
           SET status = 'final_bill_requested',
               final_bill_requested_at = COALESCE(final_bill_requested_at, datetime('now'))
           WHERE id = ? AND status = 'open'`
        ).run(ctx.diningSessionId);

        tx.prepare(
          `UPDATE bills
           SET status = 'final_requested', updated_at = datetime('now')
           WHERE dining_session_id = ? AND status = 'open'`
        ).run(ctx.diningSessionId);
      }

      // Also ensure billing/waiter queue sees a printed/final bill service notification if not already open
      const code = mode === "printed" ? "request_printed_bill" : "request_final_bill";
      const label = mode === "printed" ? "Request printed bill" : "Request final bill (counter)";
      const existingReq = tx
        .prepare(
          `SELECT id FROM service_requests
           WHERE dining_session_id = ? AND request_code = ? AND status IN ('requested', 'acknowledged', 'in_progress')
           LIMIT 1`
        )
        .get(ctx.diningSessionId, code) as { id: string } | undefined;

      if (!existingReq) {
        tx.prepare(
          `INSERT INTO service_requests (
            id, restaurant_id, dining_session_id, table_id, request_code, request_label,
            quantity, custom_note, status, requested_by_member_id
          ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, 'requested', ?)`
        ).run(
          generateId("req"),
          ctx.restaurantId,
          ctx.diningSessionId,
          ctx.tableId,
          code,
          label,
          pendingOrders.c > 0 ? "Note: pending unapproved order exists" : "",
          ctx.memberId
        );
      }

      writeAuditLog(tx, {
        restaurantId: ctx.restaurantId,
        actorType: "customer",
        actorId: ctx.memberId,
        action: mode === "printed" ? "bill.printed_requested" : "bill.final_requested",
        entityType: "dining_session",
        entityId: ctx.diningSessionId,
      });

      return { requested: true, mode, pendingOrderCount: pendingOrders.c };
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
