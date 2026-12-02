import { withTransaction } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { recalculateSessionBill } from "@/lib/billing";
import { generateId } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(request: Request) {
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
        return { error: jsonError(409, "SESSION_UNAVAILABLE", "Selected table does not have an open session.") };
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
