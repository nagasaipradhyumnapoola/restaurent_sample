import { getDb, withTransaction } from "@/lib/db";
import { requireActiveCustomer } from "@/lib/auth";
import { generateId } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";
import { getCustomerSessionSnapshot } from "@/lib/services/table-state";
import { CartUpsertSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const ctx = await requireActiveCustomer(false);
    const body = await request.json().catch(() => null);
    const parsed = CartUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Invalid cart item update.");
    }

    const { menuItemId, variantId, quantityDelta, quantity, specialInstructions, cartItemId } =
      parsed.data;

    const result = await withTransaction(async (db) => {
      const session = await db.queryOne<{ status: string }>(
        `SELECT status FROM dining_sessions WHERE id = ?`,
        [ctx.diningSessionId]
      );

      if (!session || session.status === "closed" || session.status === "settled") {
        return { error: jsonError(409, "SESSION_LOCKED", "This dining session cannot accept new cart updates.") };
      }

      const menuItem = await db.queryOne<{ id: string; is_available: number; display_name: string }>(
        `SELECT id, is_available, display_name FROM menu_items WHERE id = ? AND restaurant_id = ?`,
        [menuItemId, ctx.restaurantId]
      );

      if (!menuItem) {
        return { error: jsonError(404, "ITEM_NOT_FOUND", "Menu item not found.") };
      }

      let resolvedVariantId: string | null = variantId ?? null;
      if (resolvedVariantId) {
        const variant = await db.queryOne<{ id: string; is_available: number }>(
          `SELECT id, is_available FROM menu_item_variants WHERE id = ? AND menu_item_id = ? AND restaurant_id = ?`,
          [resolvedVariantId, menuItemId, ctx.restaurantId]
        );
        if (!variant) {
          return { error: jsonError(404, "VARIANT_NOT_FOUND", "Selected portion variant was not found.") };
        }
        if (variant.is_available !== 1 && (quantityDelta === undefined || quantityDelta > 0)) {
          return { error: jsonError(409, "ITEM_UNAVAILABLE", `${menuItem.display_name} is currently unavailable.`) };
        }
      } else {
        const defaultVariant = await db.queryOne<{ id: string }>(
          `SELECT id FROM menu_item_variants WHERE menu_item_id = ? AND is_default = 1 LIMIT 1`,
          [menuItemId]
        );
        if (defaultVariant) {
          resolvedVariantId = defaultVariant.id;
        }
      }

      const cart = await db.queryOne<{ id: string }>(
        `SELECT id FROM shared_carts WHERE dining_session_id = ?`,
        [ctx.diningSessionId]
      );

      if (!cart) {
        return { error: jsonError(404, "CART_NOT_FOUND", "Table cart not found.") };
      }

      const existingItem = cartItemId
        ? await db.queryOne<{ id: string; quantity: number; special_instructions: string }>(
            `SELECT * FROM cart_items WHERE id = ? AND cart_id = ?`,
            [cartItemId, cart.id]
          )
        : await db.queryOne<{ id: string; quantity: number; special_instructions: string }>(
            `SELECT * FROM cart_items
             WHERE cart_id = ? AND menu_item_id = ?
               AND ((variant_id IS NULL AND ? IS NULL) OR variant_id = ?)
               AND special_instructions = ?`,
            [cart.id, menuItemId, resolvedVariantId, resolvedVariantId, specialInstructions ?? ""]
          );

      const nextQty =
        quantity !== undefined
          ? quantity
          : (existingItem?.quantity ?? 0) + (quantityDelta ?? 1);

      if (nextQty > 0 && menuItem.is_available !== 1 && nextQty >= (existingItem?.quantity ?? 0)) {
        return {
          error: jsonError(
            409,
            "ITEM_UNAVAILABLE",
            `${menuItem.display_name} is currently unavailable at the kitchen.`
          ),
        };
      }

      if (nextQty <= 0) {
        if (existingItem) {
          await db.execute(`DELETE FROM cart_items WHERE id = ?`, [existingItem.id]);
        }
      } else if (existingItem) {
        await db.execute(
          `UPDATE cart_items
           SET quantity = ?,
               special_instructions = COALESCE(?, special_instructions),
               updated_at = datetime('now')
           WHERE id = ?`,
          [nextQty, specialInstructions !== undefined ? specialInstructions : null, existingItem.id]
        );
      } else {
        await db.execute(
          `INSERT INTO cart_items (
            id, restaurant_id, cart_id, menu_item_id, variant_id, quantity, special_instructions, added_by_member_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateId("ci"),
            ctx.restaurantId,
            cart.id,
            menuItemId,
            resolvedVariantId,
            nextQty,
            specialInstructions ?? "",
            ctx.memberId,
          ]
        );
      }

      await db.execute(
        `UPDATE shared_carts SET version = version + 1, updated_at = datetime('now') WHERE id = ?`,
        [cart.id]
      );

      return { snapshot: await getCustomerSessionSnapshot(db, ctx.diningSessionId, ctx.memberId) };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "cart_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    return jsonOk({ cart: result.snapshot?.cart });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  try {
    const ctx = await requireActiveCustomer(false);
    await withTransaction(async (db) => {
      const cart = await db.queryOne<{ id: string }>(
        `SELECT id FROM shared_carts WHERE dining_session_id = ?`,
        [ctx.diningSessionId]
      );
      if (cart) {
        await db.execute(`DELETE FROM cart_items WHERE cart_id = ?`, [cart.id]);
        await db.execute(
          `UPDATE shared_carts SET version = version + 1, updated_at = datetime('now') WHERE id = ?`,
          [cart.id]
        );
      }
    });

    publishRealtimeEvent({
      type: "cart_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    const db = await getDb();
    const snapshot = await getCustomerSessionSnapshot(db, ctx.diningSessionId, ctx.memberId);
    return jsonOk({ cart: snapshot?.cart });
  } catch (err) {
    return handleApiError(err);
  }
}
