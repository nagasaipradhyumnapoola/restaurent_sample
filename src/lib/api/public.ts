import { getDb } from "@/lib/db";
import { getCustomerContextFromCookie } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import {
  getCustomerSessionSnapshot,
  getMenuForRestaurant,
  getRestaurantPublicConfig,
} from "@/lib/services/table-state";

export async function handlePublicOverview() {
  try {
    const db = await getDb();
    const restaurant = await getRestaurantPublicConfig(db, "classic-foods");
    if (!restaurant) {
      return jsonError(404, "RESTAURANT_NOT_FOUND", "Default restaurant not configured.");
    }
    const tables = await db.queryAll<{
      table_number: number;
      display_label: string;
      token: string;
      session_status: string | null;
    }>(
      `SELECT t.table_number, t.display_label, qi.token,
              ds.status AS session_status
       FROM tables t
       JOIN qr_identifiers qi ON qi.table_id = t.id AND qi.is_active = 1
       LEFT JOIN dining_sessions ds ON ds.table_id = t.id AND ds.status IN ('open', 'final_bill_requested', 'settled')
       WHERE t.restaurant_id = ? AND t.table_number IN (1, 2, 3, 6)
       ORDER BY t.table_number ASC`,
      [restaurant.id]
    );
    return jsonOk({
      restaurant,
      tables: tables.map((t) => ({
        tableNumber: t.table_number,
        displayLabel: t.display_label,
        token: t.token,
        sessionStatus: t.session_status ?? "closed",
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function handlePublicTableLookup(request: Request) {
  try {
    const url = new URL(request.url);
    const restaurantSlug = url.searchParams.get("restaurantSlug") ?? "";
    const tableToken = url.searchParams.get("tableToken") ?? "";
    if (!restaurantSlug || !tableToken) {
      return jsonError(400, "BAD_REQUEST", "restaurantSlug and tableToken are required.");
    }

    const db = await getDb();
    const qrRow = await db.queryOne<{
      restaurant_id: string;
      restaurant_slug: string;
      restaurant_name: string;
      table_id: string;
      table_number: number;
      table_label: string;
      table_active: number;
      qr_active: number;
    }>(
      `SELECT r.id AS restaurant_id, r.slug AS restaurant_slug, r.name AS restaurant_name,
              t.id AS table_id, t.table_number, t.display_label AS table_label, t.is_active AS table_active,
              qi.is_active AS qr_active
       FROM qr_identifiers qi
       JOIN tables t ON t.id = qi.table_id
       JOIN restaurants r ON r.id = qi.restaurant_id
       WHERE qi.token = ? AND r.slug = ?`,
      [tableToken, restaurantSlug]
    );

    if (!qrRow || qrRow.qr_active !== 1 || qrRow.table_active !== 1) {
      return jsonOk({ state: "invalid_qr" });
    }

    const restaurant = (await getRestaurantPublicConfig(db, qrRow.restaurant_id))!;
    const activeSession = await db.queryOne<{ id: string; status: string }>(
      `SELECT id, status
       FROM dining_sessions
       WHERE table_id = ? AND status IN ('open', 'final_bill_requested', 'settled')
       LIMIT 1`,
      [qrRow.table_id]
    );

    if (!activeSession) {
      return jsonOk({
        state: "closed_table",
        restaurant,
        tableLabel: qrRow.table_label,
        tableNumber: qrRow.table_number,
      });
    }

    const existingCtx = await getCustomerContextFromCookie();
    if (
      existingCtx &&
      existingCtx.diningSessionId === activeSession.id &&
      existingCtx.sessionStatus !== "closed"
    ) {
      const snapshot = await getCustomerSessionSnapshot(db, activeSession.id, existingCtx.memberId);
      if (snapshot) {
        const menu = await getMenuForRestaurant(db, restaurant.id);
        return jsonOk({
          state: "active",
          sessionData: {
            ...snapshot,
            menu,
          },
        });
      }
    }

    return jsonOk({
      state: "needs_entry",
      entryInfo: {
        restaurantSlug: restaurant.slug,
        restaurantName: restaurant.name,
        branchAddress: `${restaurant.branch.addressLine}, ${restaurant.branch.city} — ${restaurant.branch.postalCode}`,
        tableNumber: qrRow.table_number,
        tableLabel: qrRow.table_label,
        tableToken,
        priceDisclaimer: restaurant.settings.priceDisclaimer,
        allowAssistedOrdering: restaurant.settings.allowAssistedOrdering,
        existingTableLabel:
          existingCtx && existingCtx.sessionStatus !== "closed" ? existingCtx.tableLabel : null,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
