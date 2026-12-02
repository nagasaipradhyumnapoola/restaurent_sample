import type { DbRunner } from "@/lib/db";
import { generateId } from "@/lib/crypto";

export interface AuditInput {
  restaurantId: string;
  actorType: "customer" | "staff" | "system";
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}

export async function writeAuditLog(db: DbRunner, input: AuditInput): Promise<void> {
  await db.execute(
    `INSERT INTO audit_logs (id, restaurant_id, actor_type, actor_id, action, entity_type, entity_id, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      generateId("aud"),
      input.restaurantId,
      input.actorType,
      input.actorId,
      input.action,
      input.entityType,
      input.entityId,
      JSON.stringify(input.metadata ?? {}),
    ]
  );
}
