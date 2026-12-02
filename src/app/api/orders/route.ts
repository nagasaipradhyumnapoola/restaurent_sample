import { getDb, withTransaction } from "@/lib/db";
import { requireActiveCustomer } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { recalculateSessionBill } from "@/lib/billing";
import { generateId } from "@/lib/crypto";
import { getClientIp, handleApiError, jsonError, jsonOk } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime";
import { getCustomerSessionSnapshot } from "@/lib/services/table-state";
import { OrderSubmitSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const ctx = await requireActiveCustomer(false);
    const ip = getClientIp(request);
    const rate = checkRateLimit(`order:${ctx.diningSessionId}:${ip}`, 12, 60_000);
    if (!rate.allowed) {
      return jsonError(
        429,
        "RATE_LIMITED",
        `Please wait ${rate.retryAfterSeconds}s before submitting another order.`
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = OrderSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Missing idempotency key for order submission.");
    }

    const { idempotencyKey } = parsed.data;
    const db = await getDb();

    const existingKey = await db.queryOne<{ response_json: string }>(
      `SELECT response_json FROM idempotency_keys WHERE key = ? AND scope = ?`,
      [idempotencyKey, `order:${ctx.diningSessionId}`]
    );

    if (existingKey) {
      return jsonOk(JSON.parse(existingKey.response_json));
    }

    const txResult = await withTransaction(async (tx) => {
      const lockedKey = await tx.queryOne<{ response_json: string }>(
        `SELECT response_json FROM idempotency_keys WHERE key = ? AND scope = ?`,
        [idempotencyKey, `order:${ctx.diningSessionId}`]
      );
      if (lockedKey) {
        return { replay: JSON.parse(lockedKey.response_json) };
      }

      const session = await tx.queryOne<{ status: string }>(
        `SELECT status FROM dining_sessions WHERE id = ?`,
        [ctx.diningSessionId]
      );

      if (!session || session.status === "closed" || session.status === "settled") {
        return {
          error: jsonError(
            409,
            "SESSION_LOCKED",
            "This dining session is settled or closed. Ask staff to reopen the table before ordering more."
          ),
        };
      }

      const settings = await tx.queryOne<{ order_approval_required: number }>(
        `SELECT order_approval_required FROM restaurant_settings WHERE restaurant_id = ?`,
        [ctx.restaurantId]
      );

      const approvalRequired = settings ? settings.order_approval_required === 1 : true;
      const initialStatus = approvalRequired ? "awaiting_approval" : "accepted";

      const cart = await tx.queryOne<{ id: string }>(
        `SELECT id FROM shared_carts WHERE dining_session_id = ?`,
        [ctx.diningSessionId]
      );

      if (!cart) {
        return { error: jsonError(404, "CART_NOT_FOUND", "Table cart not found.") };
      }

      const cartRows = await tx.queryAll<{
        id: string;
        menu_item_id: string;
        variant_id: string | null;
        quantity: number;
        special_instructions: string;
        display_name: string;
        item_price_paise: number;
        item_price_source: string;
        item_portion: string | null;
        item_available: number;
        variant_name: string | null;
        variant_portion: string | null;
        variant_price_paise: number | null;
        variant_price_source: string | null;
        variant_available: number | null;
      }>(
        `SELECT ci.id, ci.menu_item_id, ci.variant_id, ci.quantity, ci.special_instructions,
                mi.display_name, mi.price_paise AS item_price_paise, mi.price_source AS item_price_source,
                mi.portion_size AS item_portion, mi.is_available AS item_available,
                mv.name AS variant_name, mv.portion_size AS variant_portion,
                mv.price_paise AS variant_price_paise, mv.price_source AS variant_price_source,
                mv.is_available AS variant_available
         FROM cart_items ci
         JOIN menu_items mi ON mi.id = ci.menu_item_id
         LEFT JOIN menu_item_variants mv ON mv.id = ci.variant_id
         WHERE ci.cart_id = ?`,
        [cart.id]
      );

      if (cartRows.length === 0) {
        return {
          error: jsonError(400, "EMPTY_CART", "Your shared table cart is empty. Add items before sending an order."),
        };
      }

      const unavailable = cartRows.filter(
        (r) => r.item_available !== 1 || (r.variant_id && r.variant_available !== 1)
      );
      if (unavailable.length > 0) {
        return {
          error: jsonError(
            409,
            "ITEMS_UNAVAILABLE",
            `Remove unavailable items before submitting: ${unavailable.map((u) => u.display_name).join(", ")}.`
          ),
        };
      }

      const roundRow = await tx.queryOne<{ max_round: number }>(
        `SELECT COALESCE(MAX(round_number), 0) AS max_round FROM orders WHERE dining_session_id = ?`,
        [ctx.diningSessionId]
      );

      const roundNumber = (roundRow?.max_round ?? 0) + 1;
      const orderId = generateId("ord");

      await tx.execute(
        `INSERT INTO orders (
          id, restaurant_id, dining_session_id, round_number, status, submitted_by_member_id, idempotency_key,
          approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          ctx.restaurantId,
          ctx.diningSessionId,
          roundNumber,
          initialStatus,
          ctx.memberId,
          idempotencyKey,
          approvalRequired ? null : new Date().toISOString(),
        ]
      );

      for (const row of cartRows) {
        const unitPrice =
          row.variant_id && row.variant_price_paise != null ? row.variant_price_paise : row.item_price_paise;
        const priceSource = row.variant_price_source ?? row.item_price_source;
        const portion = row.variant_portion ?? row.item_portion;
        await tx.execute(
          `INSERT INTO order_items (
            id, restaurant_id, order_id, menu_item_id, variant_id,
            item_name_snapshot, variant_name_snapshot, portion_snapshot,
            unit_price_paise, price_source_snapshot, quantity, special_instructions, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateId("oi"),
            ctx.restaurantId,
            orderId,
            row.menu_item_id,
            row.variant_id,
            row.display_name,
            row.variant_name,
            portion,
            unitPrice,
            priceSource,
            row.quantity,
            row.special_instructions,
            initialStatus,
          ]
        );
      }

      await tx.execute(`DELETE FROM cart_items WHERE cart_id = ?`, [cart.id]);
      await tx.execute(
        `UPDATE shared_carts SET version = version + 1, updated_at = datetime('now') WHERE id = ?`,
        [cart.id]
      );

      await tx.execute(
        `UPDATE dining_sessions SET status = 'open' WHERE id = ? AND status = 'final_bill_requested'`,
        [ctx.diningSessionId]
      );
      await tx.execute(
        `UPDATE bills SET status = 'open' WHERE dining_session_id = ? AND status = 'final_requested'`,
        [ctx.diningSessionId]
      );

      if (!approvalRequired) {
        await recalculateSessionBill(tx, ctx.diningSessionId);
      }

      await writeAuditLog(tx, {
        restaurantId: ctx.restaurantId,
        actorType: "customer",
        actorId: ctx.memberId,
        action: "order.submitted",
        entityType: "order",
        entityId: orderId,
        metadata: { roundNumber, itemCount: cartRows.length, approvalRequired },
      });

      const snapshot = await getCustomerSessionSnapshot(tx, ctx.diningSessionId, ctx.memberId);
      const responsePayload = {
        orderId,
        roundNumber,
        status: initialStatus,
        snapshot,
      };

      await tx.execute(
        `INSERT INTO idempotency_keys (key, scope, response_json) VALUES (?, ?, ?)`,
        [idempotencyKey, `order:${ctx.diningSessionId}`, JSON.stringify(responsePayload)]
      );

      return { payload: responsePayload };
    });

    if ("error" in txResult && txResult.error) {
      return txResult.error;
    }
    if ("replay" in txResult && txResult.replay) {
      return jsonOk(txResult.replay);
    }

    publishRealtimeEvent({
      type: "order_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });
    publishRealtimeEvent({
      type: "cart_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });
    publishRealtimeEvent({
      type: "bill_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    return jsonOk(txResult.payload, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
