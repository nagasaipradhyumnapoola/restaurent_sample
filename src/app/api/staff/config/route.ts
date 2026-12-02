import { withTransaction } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { generateToken } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const kind = body?.kind as string | undefined;

    if (kind === "menu_availability") {
      const staff = await requireStaffPermission("menu:manage");
      const itemId = body?.itemId as string;
      const isAvailable = Boolean(body?.isAvailable);

      await withTransaction(async (tx) => {
        await tx.execute(
          `UPDATE menu_items SET is_available = ? WHERE id = ? AND restaurant_id = ?`,
          [isAvailable ? 1 : 0, itemId, staff.restaurantId]
        );
        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "menu.availability_updated",
          entityType: "menu_item",
          entityId: itemId,
          metadata: { isAvailable },
        });
      });

      publishRealtimeEvent({ type: "menu_updated", restaurantId: staff.restaurantId });
      return jsonOk({ updated: true });
    }

    if (kind === "assistance_toggle") {
      const staff = await requireStaffPermission("assistance:configure");
      const catalogueId = body?.catalogueId as string;
      const isEnabled = Boolean(body?.isEnabled);

      await withTransaction(async (tx) => {
        await tx.execute(
          `UPDATE assistance_catalogue SET is_enabled = ? WHERE id = ? AND restaurant_id = ?`,
          [isEnabled ? 1 : 0, catalogueId, staff.restaurantId]
        );
        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "assistance.catalogue_toggled",
          entityType: "assistance_catalogue",
          entityId: catalogueId,
          metadata: { isEnabled },
        });
      });

      publishRealtimeEvent({ type: "settings_updated", restaurantId: staff.restaurantId });
      return jsonOk({ updated: true });
    }

    if (kind === "settings_update") {
      const staff = await requireStaffPermission("menu:manage");
      const taxRateBps = Math.max(0, Math.min(2800, Math.round(Number(body?.taxRateBps ?? 500))));
      const taxInclusive = Boolean(body?.taxInclusive);
      const showManagerContact = Boolean(body?.showManagerContact);
      const showBillingContact = Boolean(body?.showBillingContact);
      const requestEscalationMinutes = Math.max(
        1,
        Math.min(60, Math.round(Number(body?.requestEscalationMinutes ?? 5)))
      );

      await withTransaction(async (tx) => {
        await tx.execute(
          `UPDATE restaurant_settings
           SET tax_rate_bps = ?,
               tax_inclusive = ?,
               tax_label = ?,
               show_manager_contact = ?,
               show_billing_contact = ?,
               request_escalation_minutes = ?,
               updated_at = datetime('now')
           WHERE restaurant_id = ?`,
          [
            taxRateBps,
            taxInclusive ? 1 : 0,
            taxRateBps === 0
              ? "Tax Exempt"
              : `GST (${(taxRateBps / 100).toFixed(taxRateBps % 100 === 0 ? 0 : 1)}%)`,
            showManagerContact ? 1 : 0,
            showBillingContact ? 1 : 0,
            requestEscalationMinutes,
            staff.restaurantId,
          ]
        );
        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "settings.updated",
          entityType: "restaurant_settings",
          entityId: staff.restaurantId,
        });
      });

      publishRealtimeEvent({ type: "settings_updated", restaurantId: staff.restaurantId });
      return jsonOk({ updated: true });
    }

    if (kind === "rotate_qr") {
      const staff = await requireStaffPermission("qr:manage");
      const tableId = body?.tableId as string;
      const tableRow = await withTransaction(async (tx) => {
        const tbl = await tx.queryOne<{ table_number: number }>(
          `SELECT table_number FROM tables WHERE id = ? AND restaurant_id = ?`,
          [tableId, staff.restaurantId]
        );
        if (!tbl) return null;

        const newToken = `cf-t${String(tbl.table_number).padStart(2, "0")}-${generateToken(6).toLowerCase()}`;
        await tx.execute(
          `UPDATE qr_identifiers SET token = ?, rotated_at = datetime('now') WHERE table_id = ? AND restaurant_id = ?`,
          [newToken, tableId, staff.restaurantId]
        );

        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "qr.rotated",
          entityType: "table",
          entityId: tableId,
        });
        return { newToken };
      });

      if (!tableRow) {
        return jsonError(404, "TABLE_NOT_FOUND", "Table not found.");
      }
      return jsonOk({ rotated: true, token: tableRow.newToken });
    }

    return jsonError(400, "INVALID_KIND", "Unsupported configuration action.");
  } catch (err) {
    return handleApiError(err);
  }
}
