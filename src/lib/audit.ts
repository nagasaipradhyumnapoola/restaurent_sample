import type { DatabaseSync } from "node:sqlite";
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

export function writeAuditLog(db: DatabaseSync, input: AuditInput): void {
  db.prepare(
    `INSERT INTO audit_logs (id, restaurant_id, actor_type, actor_id, action, entity_type, entity_id, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    generateId("aud"),
    input.restaurantId,
    input.actorType,
    input.actorId,
    input.action,
    input.entityType,
    input.entityId,
    JSON.stringify(input.metadata ?? {})
  );
}
