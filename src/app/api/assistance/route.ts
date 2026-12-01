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

    const result = withTransaction((tx) => {
      let label = "Custom request";
      let resolvedCatalogueId: string | null = null;
      let resolvedQty = quantity;

      if (requestCode !== "custom") {
        const cat = tx
          .prepare(
            `SELECT * FROM assistance_catalogue
             WHERE restaurant_id = ? AND is_enabled = 1 AND (id = ? OR code = ?)
             LIMIT 1`
          )
          .get(ctx.restaurantId, catalogueItemId ?? "", requestCode) as
          | {
              id: string;
              code: string;
              label: string;
              supports_quantity: number;
              max_quantity: number;
            }
          | undefined;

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

        // Prevent duplicate identical pending requests unless custom note differs or it's something_else
        if (cat.code !== "something_else") {
          const duplicate = tx
            .prepare(
              `SELECT id, status, quantity FROM service_requests
               WHERE dining_session_id = ? AND request_code = ?
                 AND status IN ('requested', 'acknowledged', 'in_progress')
                 AND custom_note = ?
               LIMIT 1`
            )
            .get(ctx.diningSessionId, cat.code, customNote) as
            | { id: string; status: string; quantity: number }
            | undefined;

          if (duplicate) {
            if (cat.supports_quantity === 1 && duplicate.quantity !== resolvedQty) {
              // Allow adding additional quantity if requested explicitly
              const updatedQty = Math.min(cat.max_quantity, duplicate.quantity + resolvedQty);
              tx.prepare(`UPDATE service_requests SET quantity = ? WHERE id = ?`).run(
                updatedQty,
                duplicate.id
              );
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
      tx.prepare(
        `INSERT INTO service_requests (
          id, restaurant_id, dining_session_id, table_id, catalogue_item_id,
          request_code, request_label, quantity, custom_note, status, requested_by_member_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?)`
      ).run(
        requestId,
        ctx.restaurantId,
        ctx.diningSessionId,
        ctx.tableId,
        resolvedCatalogueId,
        requestCode,
        label,
        resolvedQty,
        customNote,
        ctx.memberId
      );

      writeAuditLog(tx, {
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
