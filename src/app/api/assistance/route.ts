import { withTransaction } from "@/lib/db";
import { requireActiveCustomer } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { generateId } from "@/lib/crypto";
import { getClientIp, handleApiError, jsonError, jsonOk } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime";
import { AssistanceCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const ctx = await requireActiveCustomer(true);
    const ip = getClientIp(request);
    const rate = checkRateLimit(`assist:${ctx.diningSessionId}:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      return jsonError(
        429,
        "RATE_LIMITED",
        `Please wait ${rate.retryAfterSeconds}s before sending another request.`
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = AssistanceCreateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Please select a valid assistance option.");
    }

    const { catalogueItemId, requestCode, quantity, customNote } = parsed.data;

    const result = await withTransaction(async (tx) => {
      let label = "Custom request";
      let resolvedCatalogueId: string | null = null;
      let resolvedQty = quantity;

      if (requestCode !== "custom") {
        const cat = await tx.queryOne<{
          id: string;
          code: string;
          label: string;
          supports_quantity: number;
          max_quantity: number;
        }>(
          `SELECT * FROM assistance_catalogue
           WHERE restaurant_id = ? AND is_enabled = 1 AND (id = ? OR code = ?)
           LIMIT 1`,
          [ctx.restaurantId, catalogueItemId ?? "", requestCode]
        );

        if (!cat) {
          return {
            error: jsonError(404, "ASSISTANCE_UNAVAILABLE", "This assistance option is currently unavailable."),
          };
        }

        resolvedCatalogueId = cat.id;
        label = cat.label;
        resolvedQty = cat.supports_quantity === 1 ? Math.min(cat.max_quantity, Math.max(1, quantity)) : 1;

        if (cat.code === "something_else" && !customNote.trim()) {
          return {
            error: jsonError(400, "NOTE_REQUIRED", "Please enter a brief note describing what you need."),
          };
        }

        if (cat.code !== "something_else") {
          const duplicate = await tx.queryOne<{ id: string; status: string; quantity: number }>(
            `SELECT id, status, quantity FROM service_requests
             WHERE dining_session_id = ? AND request_code = ?
               AND status IN ('requested', 'acknowledged', 'in_progress')
               AND custom_note = ?
             LIMIT 1`,
            [ctx.diningSessionId, cat.code, customNote]
          );

          if (duplicate) {
            if (cat.supports_quantity === 1 && duplicate.quantity !== resolvedQty) {
              const updatedQty = Math.min(cat.max_quantity, duplicate.quantity + resolvedQty);
              await tx.execute(`UPDATE service_requests SET quantity = ? WHERE id = ?`, [
                updatedQty,
                duplicate.id,
              ]);
              return { requestId: duplicate.id, mergedQuantity: updatedQty, status: duplicate.status };
            }
            return {
              error: jsonError(
                409,
                "DUPLICATE_REQUEST",
                `${cat.label} is already pending with staff (${duplicate.status.replace("_", " ")}).`
              ),
            };
          }
        }
      } else if (!customNote.trim()) {
        return {
          error: jsonError(400, "NOTE_REQUIRED", "Please write what you need for your custom request."),
        };
      }

      const requestId = generateId("req");
      await tx.execute(
        `INSERT INTO service_requests (
          id, restaurant_id, dining_session_id, table_id, catalogue_item_id,
          request_code, request_label, quantity, custom_note, status, requested_by_member_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?)`,
        [
          requestId,
          ctx.restaurantId,
          ctx.diningSessionId,
          ctx.tableId,
          resolvedCatalogueId,
          requestCode,
          label,
          resolvedQty,
          customNote,
          ctx.memberId,
        ]
      );

      await writeAuditLog(tx, {
        restaurantId: ctx.restaurantId,
        actorType: "customer",
        actorId: ctx.memberId,
        action: "assistance.requested",
        entityType: "service_request",
        entityId: requestId,
        metadata: { requestCode, quantity: resolvedQty },
      });

      return { requestId, status: "requested" };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "assistance_updated",
      restaurantId: ctx.restaurantId,
      diningSessionId: ctx.diningSessionId,
    });

    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
