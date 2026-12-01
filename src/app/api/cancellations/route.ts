import { withTransaction } from "@/lib/db";
import { requireActiveCustomer } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { generateId } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";
import { CancellationRequestCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const ctx = await requireActiveCustomer(false);
    const body = await request.json().catch(() => null);
    const parsed = CancellationRequestCreateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Please select a valid quantity and cancellation reason.");
    }

    const { orderItemId, requestedQuantity, reasonCode, reasonNote } = parsed.data;

    const result = withTransaction((tx) => {
      const item = tx
        .prepare(
          `SELECT oi.*, o.dining_session_id, o.status AS order_status
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           WHERE oi.id = ? AND o.dining_session_id = ?`
        )
        .get(orderItemId, ctx.diningSessionId) as
        | {
            id: string;
            order_id: string;
            quantity: number;
            cancelled_quantity: number;
            status: string;
            order_status: string;
            item_name_snapshot: string;
          }
        | undefined;

      if (!item) {
        return { error: jsonError(404, "ORDER_ITEM_NOT_FOUND", "Order item not found for this table.") };
      }

      if (["rejected", "cancelled"].includes(item.status)) {
        return { error: jsonError(409, "ALREADY_CANCELLED", "This item is already rejected or cancelled.") };
      }

      const pendingQtyRow = tx
        .prepare(
          `SELECT COALESCE(SUM(requested_quantity), 0) AS pending_qty
           FROM cancellation_requests
           WHERE order_item_id = ? AND status = 'pending'`
        )
        .get(orderItemId) as { pending_qty: number };

      const remaining = item.quantity - item.cancelled_quantity - pendingQtyRow.pending_qty;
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
      tx.prepare(
        `INSERT INTO cancellation_requests (
          id, restaurant_id, dining_session_id, order_id, order_item_id,
          requested_quantity, reason_code, reason_note, status,
          initiated_by_type, initiated_by_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'customer', ?)`
      ).run(
        requestId,
        ctx.restaurantId,
        ctx.diningSessionId,
        item.order_id,
        item.id,
        requestedQuantity,
        reasonCode,
        reasonNote,
        ctx.memberId
      );

      writeAuditLog(tx, {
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
