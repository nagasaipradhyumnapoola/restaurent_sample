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

    const result = withTransaction((db) => {
      const session = db
        .prepare(`SELECT status FROM dining_sessions WHERE id = ?`)
        .get(ctx.diningSessionId) as { status: string } | undefined;

      if (!session || session.status === "closed" || session.status === "settled") {
        return { error: jsonError(409, "SESSION_LOCKED", "This dining session cannot accept new cart updates.") };
      }

      const menuItem = db
        .prepare(`SELECT id, is_available, display_name FROM menu_items WHERE id = ? AND restaurant_id = ?`)
        .get(menuItemId, ctx.restaurantId) as
        | { id: string; is_available: number; display_name: string }
        | undefined;

      if (!menuItem) {
        return { error: jsonError(404, "ITEM_NOT_FOUND", "Menu item not found.") };
      }

      let resolvedVariantId: string | null = variantId ?? null;
      if (resolvedVariantId) {
        const variant = db
          .prepare(
            `SELECT id, is_available FROM menu_item_variants WHERE id = ? AND menu_item_id = ? AND restaurant_id = ?`
          )
          .get(resolvedVariantId, menuItemId, ctx.restaurantId) as
          | { id: string; is_available: number }
          | undefined;
        if (!variant) {
          return { error: jsonError(404, "VARIANT_NOT_FOUND", "Selected portion variant was not found.") };
        }
        if (variant.is_available !== 1 && (quantityDelta === undefined || quantityDelta > 0)) {
          return { error: jsonError(409, "ITEM_UNAVAILABLE", `${menuItem.display_name} is currently unavailable.`) };
        }
      } else {
        const defaultVariant = db
          .prepare(
            `SELECT id FROM menu_item_variants WHERE menu_item_id = ? AND is_default = 1 LIMIT 1`
          )
          .get(menuItemId) as { id: string } | undefined;
        if (defaultVariant) {
          resolvedVariantId = defaultVariant.id;
        }
      }

      const cart = db
        .prepare(`SELECT id FROM shared_carts WHERE dining_session_id = ?`)
        .get(ctx.diningSessionId) as { id: string } | undefined;

      if (!cart) {
        return { error: jsonError(404, "CART_NOT_FOUND", "Table cart not found.") };
      }

      const existingItem = cartItemId
        ? (db
            .prepare(`SELECT * FROM cart_items WHERE id = ? AND cart_id = ?`)
            .get(cartItemId, cart.id) as
            | { id: string; quantity: number; special_instructions: string }
            | undefined)
        : (db
            .prepare(
              `SELECT * FROM cart_items
               WHERE cart_id = ? AND menu_item_id = ?
                 AND ((variant_id IS NULL AND ? IS NULL) OR variant_id = ?)
                 AND special_instructions = ?`
            )
            .get(
              cart.id,
              menuItemId,
              resolvedVariantId,
              resolvedVariantId,
              specialInstructions ?? ""
            ) as { id: string; quantity: number; special_instructions: string } | undefined);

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
          db.prepare(`DELETE FROM cart_items WHERE id = ?`).run(existingItem.id);
        }
      } else if (existingItem) {
        db.prepare(
          `UPDATE cart_items
           SET quantity = ?,
               special_instructions = COALESCE(?, special_instructions),
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          nextQty,
          specialInstructions !== undefined ? specialInstructions : null,
          existingItem.id
        );
      } else {
        db.prepare(
          `INSERT INTO cart_items (
            id, restaurant_id, cart_id, menu_item_id, variant_id, quantity, special_instructions, added_by_member_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          generateId("ci"),
          ctx.restaurantId,
          cart.id,
          menuItemId,
          resolvedVariantId,
          nextQty,
          specialInstructions ?? "",
          ctx.memberId
        );
      }

      db.prepare(
        `UPDATE shared_carts SET version = version + 1, updated_at = datetime('now') WHERE id = ?`
      ).run(cart.id);

      return { snapshot: getCustomerSessionSnapshot(db, ctx.diningSessionId, ctx.memberId) };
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
    withTransaction((db) => {
      const cart = db
        .prepare(`SELECT id FROM shared_carts WHERE dining_session_id = ?`)
        .get(ctx.diningSessionId) as { id: string } | undefined;
      if (cart) {
        db.prepare(`DELETE FROM cart_items WHERE cart_id = ?`).run(cart.id);
        db.prepare(
          `UPDATE shared_carts SET version = version + 1, updated_at = datetime('now') WHERE id = ?`
        ).run(cart.id);
      }
    });

    publishRealtimeEvent({
      type: "cart_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    const db = getDb();
    const snapshot = getCustomerSessionSnapshot(db, ctx.diningSessionId, ctx.memberId);
    return jsonOk({ cart: snapshot?.cart });
  } catch (err) {
    return handleApiError(err);
  }
}
