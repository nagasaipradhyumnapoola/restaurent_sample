import { withTransaction } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireStaffPermission("assistance:handle");
    const { id } = await context.params;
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
