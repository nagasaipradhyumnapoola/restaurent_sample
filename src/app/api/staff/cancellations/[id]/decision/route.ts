import { withTransaction } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { recalculateSessionBill } from "@/lib/billing";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireStaffPermission("cancellation:decide");
    const { id } = await context.params;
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
        return { error: jsonError(409, "ALREADY_DECIDED", "This cancellation request has already been processed.") };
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
