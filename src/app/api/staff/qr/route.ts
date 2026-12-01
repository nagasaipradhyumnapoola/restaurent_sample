import QRCode from "qrcode";
import { getDb } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const staff = await requireStaffPermission("qr:manage");
    const urlObj = new URL(request.url);
    const origin = urlObj.searchParams.get("origin") || urlObj.origin;

    const db = getDb();
    const restaurant = db
      .prepare(`SELECT slug, name FROM restaurants WHERE id = ?`)
      .get(staff.restaurantId) as { slug: string; name: string };

    const rows = db
      .prepare(
        `SELECT t.id AS table_id, t.table_number, t.display_label, t.seating_capacity,
                qi.token, qi.rotated_at
         FROM tables t
         JOIN qr_identifiers qi ON qi.table_id = t.id AND qi.is_active = 1
         WHERE t.restaurant_id = ? AND t.is_active = 1
         ORDER BY t.table_number ASC`
      )
      .all(staff.restaurantId) as Array<{
      table_id: string;
      table_number: number;
      display_label: string;
      seating_capacity: number;
      token: string;
      rotated_at: string | null;
    }>;

    const cards = await Promise.all(
      rows.map(async (row) => {
        const relativePath = `/r/${restaurant.slug}/t/${row.token}`;
        const fullUrl = `${origin}${relativePath}`;
        const svg = await QRCode.toString(fullUrl, {
          type: "svg",
          margin: 1,
          color: {
            dark: "#24231F",
            light: "#FAF8F3",
          },
          width: 240,
        });
        const pngDataUrl = await QRCode.toDataURL(fullUrl, {
          margin: 2,
          color: {
            dark: "#24231F",
            light: "#FFFFFF",
          },
          width: 480,
        });
        return {
          tableId: row.table_id,
          tableNumber: row.table_number,
          displayLabel: row.display_label,
          seatingCapacity: row.seating_capacity,
          token: row.token,
          rotatedAt: row.rotated_at,
          relativePath,
          fullUrl,
          svg,
          pngDataUrl,
        };
      })
    );

    return jsonOk({
      restaurantName: restaurant.name,
      restaurantSlug: restaurant.slug,
      cards,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
