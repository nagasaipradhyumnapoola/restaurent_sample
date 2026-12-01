import { withTransaction } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { generateId } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";
import { CancellationRequestCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const staff = await requireStaffPermission("cancellation:request");
    const body = await request.json().catch(() => null);
    const parsed = CancellationRequestCreateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Please select a valid quantity and reason.");
    }

    const { orderItemId, requestedQuantity, reasonCode, reasonNote } = parsed.data;

    const result = withTransaction((tx) => {
      const item = tx
        .prepare(
          `SELECT oi.*, o.dining_session_id
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           WHERE oi.id = ? AND oi.restaurant_id = ?`
        )
        .get(orderItemId, staff.restaurantId) as
        | {
            id: string;
            order_id: string;
            dining_session_id: string;
            quantity: number;
            cancelled_quantity: number;
            status: string;
            item_name_snapshot: string;
          }
        | undefined;

      if (!item) {
        return { error: jsonError(404, "ITEM_NOT_FOUND", "Order item not found.") };
      }
      if (["rejected", "cancelled"].includes(item.status)) {
        return { error: jsonError(409, "ALREADY_CANCELLED", "Item is already cancelled or rejected.") };
      }

      const pending = tx
        .prepare(
          `SELECT COALESCE(SUM(requested_quantity), 0) AS pending_qty
           FROM cancellation_requests WHERE order_item_id = ? AND status = 'pending'`
        )
        .get(orderItemId) as { pending_qty: number };

      const remaining = item.quantity - item.cancelled_quantity - pending.pending_qty;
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
      tx.prepare(
        `INSERT INTO cancellation_requests (
          id, restaurant_id, dining_session_id, order_id, order_item_id,
          requested_quantity, reason_code, reason_note, status,
          initiated_by_type, initiated_by_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'staff', ?)`
      ).run(
        reqId,
        staff.restaurantId,
        item.dining_session_id,
        item.order_id,
        item.id,
        requestedQuantity,
        reasonCode,
        reasonNote,
        staff.staffId
      );

      writeAuditLog(tx, {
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
