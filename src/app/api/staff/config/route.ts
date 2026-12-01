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

      withTransaction((tx) => {
        tx.prepare(`UPDATE menu_items SET is_available = ? WHERE id = ? AND restaurant_id = ?`).run(
          isAvailable ? 1 : 0,
          itemId,
          staff.restaurantId
        );
        writeAuditLog(tx, {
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

      withTransaction((tx) => {
        tx.prepare(
          `UPDATE assistance_catalogue SET is_enabled = ? WHERE id = ? AND restaurant_id = ?`
        ).run(isEnabled ? 1 : 0, catalogueId, staff.restaurantId);
        writeAuditLog(tx, {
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

      withTransaction((tx) => {
        tx.prepare(
          `UPDATE restaurant_settings
           SET tax_rate_bps = ?,
               tax_inclusive = ?,
               tax_label = ?,
               show_manager_contact = ?,
               show_billing_contact = ?,
               request_escalation_minutes = ?,
               updated_at = datetime('now')
           WHERE restaurant_id = ?`
        ).run(
          taxRateBps,
          taxInclusive ? 1 : 0,
          taxRateBps === 0 ? "Tax Exempt" : `GST (${(taxRateBps / 100).toFixed(taxRateBps % 100 === 0 ? 0 : 1)}%)`,
          showManagerContact ? 1 : 0,
          showBillingContact ? 1 : 0,
          requestEscalationMinutes,
          staff.restaurantId
        );
        writeAuditLog(tx, {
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

    if (kind === "model_config_update") {
      const staff = await requireStaffPermission("menu:manage");
      const modelProvider = String(body?.modelProvider ?? "").trim().slice(0, 64);
      const modelName = String(body?.modelName ?? "").trim().slice(0, 128);
      const modelBaseUrl = String(body?.modelBaseUrl ?? "").trim().slice(0, 256);
      const modelApiKey = String(body?.modelApiKey ?? "").trim().slice(0, 512);
      const clearKey = Boolean(body?.clearKey);

      withTransaction((tx) => {
        const existing = tx
          .prepare(`SELECT model_api_key FROM restaurant_integrations WHERE restaurant_id = ?`)
          .get(staff.restaurantId) as { model_api_key: string } | undefined;

        const nextKey = clearKey ? "" : modelApiKey || existing?.model_api_key || "";

        tx.prepare(
          `INSERT INTO restaurant_integrations (
            restaurant_id, model_provider, model_name, model_api_key, model_base_url, updated_by_staff_id, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(restaurant_id) DO UPDATE SET
            model_provider = excluded.model_provider,
            model_name = excluded.model_name,
            model_api_key = excluded.model_api_key,
            model_base_url = excluded.model_base_url,
            updated_by_staff_id = excluded.updated_by_staff_id,
            updated_at = datetime('now')`
        ).run(
          staff.restaurantId,
          modelProvider,
          modelName,
          nextKey,
          modelBaseUrl,
          staff.staffId
        );

        writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: clearKey ? "integrations.model_key_cleared" : "integrations.model_updated",
          entityType: "restaurant_integrations",
          entityId: staff.restaurantId,
          metadata: { modelProvider, hasKey: Boolean(nextKey) },
        });
      });

      return jsonOk({ updated: true });
    }

    if (kind === "rotate_qr") {
      const staff = await requireStaffPermission("qr:manage");
      const tableId = body?.tableId as string;
      const tableRow = withTransaction((tx) => {
        const tbl = tx
          .prepare(`SELECT table_number FROM tables WHERE id = ? AND restaurant_id = ?`)
          .get(tableId, staff.restaurantId) as { table_number: number } | undefined;
        if (!tbl) return null;

        const newToken = `cf-t${String(tbl.table_number).padStart(2, "0")}-${generateToken(6).toLowerCase()}`;
        tx.prepare(
          `UPDATE qr_identifiers SET token = ?, rotated_at = datetime('now') WHERE table_id = ? AND restaurant_id = ?`
        ).run(newToken, tableId, staff.restaurantId);

        writeAuditLog(tx, {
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
