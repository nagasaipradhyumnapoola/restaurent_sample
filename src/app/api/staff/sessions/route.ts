import { withTransaction } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { generateId } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(request: Request) {
  try {
    const staff = await requireStaffPermission("session:manage");
    const body = await request.json().catch(() => null);
    const action = body?.action as string | undefined;
    const tableId = body?.tableId as string | undefined;
    const sessionId = body?.sessionId as string | undefined;

    if (!action || !["open", "close", "reopen"].includes(action)) {
      return jsonError(400, "INVALID_ACTION", "Action must be open, close, or reopen.");
    }

    let affectedSessionId: string | undefined;

    const result = await withTransaction(async (tx) => {
      if (action === "open") {
        if (!tableId) {
          return { error: jsonError(400, "TABLE_REQUIRED", "tableId is required to open a session.") };
        }
        const table = await tx.queryOne<{
          id: string;
          branch_id: string;
          table_number: number;
          display_label: string;
        }>(`SELECT * FROM tables WHERE id = ? AND restaurant_id = ?`, [tableId, staff.restaurantId]);

        if (!table) {
          return { error: jsonError(404, "TABLE_NOT_FOUND", "Table not found.") };
        }

        const existing = await tx.queryOne<{ id: string; status: string }>(
          `SELECT id, status FROM dining_sessions WHERE table_id = ? AND status IN ('open', 'final_bill_requested', 'settled')`,
          [tableId]
        );

        if (existing) {
          return {
            error: jsonError(
              409,
              "SESSION_ALREADY_OPEN",
              `${table.display_label} already has an active session (${existing.status}).`
            ),
          };
        }

        const settings = await tx.queryOne<{ tax_rate_bps: number; tax_inclusive: number }>(
          `SELECT tax_rate_bps, tax_inclusive FROM restaurant_settings WHERE restaurant_id = ?`,
          [staff.restaurantId]
        );

        const newSessionId = generateId("sess");
        affectedSessionId = newSessionId;
        await tx.execute(
          `INSERT INTO dining_sessions (
            id, restaurant_id, branch_id, table_id, status, join_secret, opened_by_staff_id
          ) VALUES (?, ?, ?, ?, 'open', ?, ?)`,
          [newSessionId, staff.restaurantId, table.branch_id, table.id, generateId("sec"), staff.staffId]
        );

        await tx.execute(
          `INSERT INTO shared_carts (id, restaurant_id, dining_session_id, version) VALUES (?, ?, ?, 1)`,
          [generateId("cart"), staff.restaurantId, newSessionId]
        );

        const billCount =
          (
            await tx.queryOne<{ c: number }>(
              `SELECT COUNT(*) AS c FROM bills WHERE restaurant_id = ?`,
              [staff.restaurantId]
            )
          )?.c ?? 0;
        const billNum = `CF-${1001 + billCount}`;
        await tx.execute(
          `INSERT INTO bills (id, restaurant_id, dining_session_id, bill_number, status, tax_rate_bps, tax_inclusive)
           VALUES (?, ?, ?, ?, 'open', ?, ?)`,
          [
            generateId("bill"),
            staff.restaurantId,
            newSessionId,
            billNum,
            settings?.tax_rate_bps ?? 500,
            settings?.tax_inclusive ?? 0,
          ]
        );

        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "session.opened",
          entityType: "dining_session",
          entityId: newSessionId,
          metadata: { tableId: table.id, tableNumber: table.table_number },
        });

        return { sessionId: newSessionId, status: "open" };
      }

      if (action === "close") {
        if (!sessionId) {
          return { error: jsonError(400, "SESSION_REQUIRED", "sessionId is required to close a session.") };
        }
        const session = await tx.queryOne<{ id: string; status: string }>(
          `SELECT * FROM dining_sessions WHERE id = ? AND restaurant_id = ?`,
          [sessionId, staff.restaurantId]
        );

        if (!session) {
          return { error: jsonError(404, "SESSION_NOT_FOUND", "Dining session not found.") };
        }
        if (session.status === "closed") {
          return { sessionId, status: "closed" };
        }

        const bill = await tx.queryOne<{ status: string; total_paise: number }>(
          `SELECT status, total_paise FROM bills WHERE dining_session_id = ?`,
          [sessionId]
        );

        if (bill && bill.total_paise > 0 && bill.status !== "settled" && !body?.forceClose) {
          return {
            error: jsonError(
              409,
              "BILL_UNSETTLED",
              "Record counter settlement before closing a session with a non-zero bill."
            ),
          };
        }

        affectedSessionId = sessionId;
        await tx.execute(
          `UPDATE dining_sessions
           SET status = 'closed', closed_by_staff_id = ?, closed_at = datetime('now')
           WHERE id = ?`,
          [staff.staffId, sessionId]
        );

        await tx.execute(
          `UPDATE dining_session_members SET revoked_at = datetime('now') WHERE dining_session_id = ? AND revoked_at IS NULL`,
          [sessionId]
        );

        await writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "session.closed",
          entityType: "dining_session",
          entityId: sessionId,
        });

        return { sessionId, status: "closed" };
      }

      if (!sessionId) {
        return { error: jsonError(400, "SESSION_REQUIRED", "sessionId is required to reopen.") };
      }
      const session = await tx.queryOne<{ id: string; status: string }>(
        `SELECT * FROM dining_sessions WHERE id = ? AND restaurant_id = ?`,
        [sessionId, staff.restaurantId]
      );

      if (!session || session.status === "closed") {
        return {
          error: jsonError(
            409,
            "CANNOT_REOPEN_CLOSED",
            "A closed session cannot be reopened. Open a fresh dining session instead."
          ),
        };
      }

      affectedSessionId = sessionId;
      await tx.execute(
        `UPDATE dining_sessions
         SET status = 'open', reopened_count = reopened_count + 1
         WHERE id = ?`,
        [sessionId]
      );
      await tx.execute(
        `UPDATE bills SET status = 'open', updated_at = datetime('now') WHERE dining_session_id = ? AND status != 'settled'`,
        [sessionId]
      );

      await writeAuditLog(tx, {
        restaurantId: staff.restaurantId,
        actorType: "staff",
        actorId: staff.staffId,
        action: "session.reopened",
        entityType: "dining_session",
        entityId: sessionId,
      });

      return { sessionId, status: "open" };
    });

    if ("error" in result && result.error) {
      return result.error;
    }

    publishRealtimeEvent({
      type: "session_updated",
      restaurantId: staff.restaurantId,
      diningSessionId: affectedSessionId,
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
