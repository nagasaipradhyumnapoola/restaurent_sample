import { withTransaction } from "@/lib/db";
import { requireActiveCustomer } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireActiveCustomer(true);
    const { id } = await context.params;

    const result = withTransaction((tx) => {
      const reqRow = tx
        .prepare(
          `SELECT id, status, request_label FROM service_requests
           WHERE id = ? AND dining_session_id = ?`
        )
        .get(id, ctx.diningSessionId) as
        | { id: string; status: string; request_label: string }
        | undefined;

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

      tx.prepare(
        `UPDATE service_requests SET status = 'cancelled', cancelled_at = datetime('now') WHERE id = ?`
      ).run(id);

      writeAuditLog(tx, {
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
