import { withTransaction } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { recalculateSessionBill } from "@/lib/billing";
import { generateId } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const staff = await requireStaffPermission("bill:settle");
    const { sessionId } = await context.params;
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
