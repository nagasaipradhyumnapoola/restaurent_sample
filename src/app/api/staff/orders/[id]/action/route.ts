import { withTransaction } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { recalculateSessionBill } from "@/lib/billing";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";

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

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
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
