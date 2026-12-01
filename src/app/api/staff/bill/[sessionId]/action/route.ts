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

    const result = withTransaction((tx) => {
      const bill = tx
        .prepare(`SELECT * FROM bills WHERE dining_session_id = ? AND restaurant_id = ?`)
        .get(sessionId, staff.restaurantId) as
        | { id: string; status: string; total_paise: number }
        | undefined;

      if (!bill) {
        return { error: jsonError(404, "BILL_NOT_FOUND", "Bill not found.") };
      }

      if (action === "discount") {
        const discountPaise = Math.max(0, Math.round(Number(body?.discountPaise ?? 0)));
        tx.prepare(`UPDATE bills SET discount_paise = ? WHERE id = ?`).run(discountPaise, bill.id);
        const totals = recalculateSessionBill(tx, sessionId);
        writeAuditLog(tx, {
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
        const pendingOrders = tx
          .prepare(
            `SELECT COUNT(*) AS c FROM orders WHERE dining_session_id = ? AND status = 'awaiting_approval'`
          )
          .get(sessionId) as { c: number };

        if (pendingOrders.c > 0) {
          return {
            error: jsonError(
              409,
              "PENDING_ORDERS_EXIST",
              "Approve or reject all awaiting orders before finalising the bill."
            ),
          };
        }

        const totals = recalculateSessionBill(tx, sessionId);
        tx.prepare(
          `UPDATE bills
           SET status = 'finalised', finalised_by_staff_id = ?, finalised_at = datetime('now'), updated_at = datetime('now')
           WHERE id = ?`
        ).run(staff.staffId, bill.id);

        writeAuditLog(tx, {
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

      // settle (record externally collected offline payment)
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

      const totals = recalculateSessionBill(tx, sessionId);
      const settlementId = generateId("stl");
      const amountPaise =
        typeof body?.amountPaise === "number" ? Math.max(0, Math.round(body.amountPaise)) : totals.totalPaise;

      tx.prepare(
        `INSERT INTO settlement_records (
          id, restaurant_id, bill_id, dining_session_id, payment_method, amount_paise, reference_note, recorded_by_staff_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        settlementId,
        staff.restaurantId,
        bill.id,
        sessionId,
        paymentMethod,
        amountPaise,
        (body?.referenceNote as string | undefined)?.trim() ?? null,
        staff.staffId
      );

      tx.prepare(
        `UPDATE bills
         SET status = 'settled', finalised_by_staff_id = COALESCE(finalised_by_staff_id, ?),
             finalised_at = COALESCE(finalised_at, datetime('now')), updated_at = datetime('now')
         WHERE id = ?`
      ).run(staff.staffId, bill.id);

      tx.prepare(
        `UPDATE dining_sessions
         SET status = 'settled', settled_at = datetime('now')
         WHERE id = ?`
      ).run(sessionId);

      // Complete any pending printed/final bill service requests
      tx.prepare(
        `UPDATE service_requests
         SET status = 'completed', completed_by_staff_id = ?, completed_at = datetime('now')
         WHERE dining_session_id = ? AND request_code IN ('request_printed_bill', 'request_final_bill')
           AND status IN ('requested', 'acknowledged', 'in_progress')`
      ).run(staff.staffId, sessionId);

      writeAuditLog(tx, {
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
