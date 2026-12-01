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

    const result = withTransaction((tx) => {
      if (action === "open") {
        if (!tableId) {
          return { error: jsonError(400, "TABLE_REQUIRED", "tableId is required to open a session.") };
        }
        const table = tx
          .prepare(`SELECT * FROM tables WHERE id = ? AND restaurant_id = ?`)
          .get(tableId, staff.restaurantId) as
          | { id: string; branch_id: string; table_number: number; display_label: string }
          | undefined;

        if (!table) {
          return { error: jsonError(404, "TABLE_NOT_FOUND", "Table not found.") };
        }

        const existing = tx
          .prepare(
            `SELECT id, status FROM dining_sessions WHERE table_id = ? AND status IN ('open', 'final_bill_requested', 'settled')`
          )
          .get(tableId) as { id: string; status: string } | undefined;

        if (existing) {
          return {
            error: jsonError(
              409,
              "SESSION_ALREADY_OPEN",
              `${table.display_label} already has an active session (${existing.status}).`
            ),
          };
        }

        const settings = tx
          .prepare(`SELECT tax_rate_bps, tax_inclusive FROM restaurant_settings WHERE restaurant_id = ?`)
          .get(staff.restaurantId) as { tax_rate_bps: number; tax_inclusive: number };

        const newSessionId = generateId("sess");
        affectedSessionId = newSessionId;
        tx.prepare(
          `INSERT INTO dining_sessions (
            id, restaurant_id, branch_id, table_id, status, join_secret, opened_by_staff_id
          ) VALUES (?, ?, ?, ?, 'open', ?, ?)`
        ).run(newSessionId, staff.restaurantId, table.branch_id, table.id, generateId("sec"), staff.staffId);

        tx.prepare(
          `INSERT INTO shared_carts (id, restaurant_id, dining_session_id, version) VALUES (?, ?, ?, 1)`
        ).run(generateId("cart"), staff.restaurantId, newSessionId);

        const billCount = (
          tx.prepare(`SELECT COUNT(*) AS c FROM bills WHERE restaurant_id = ?`).get(staff.restaurantId) as {
            c: number;
          }
        ).c;
        const billNum = `CF-${1001 + billCount}`;
        tx.prepare(
          `INSERT INTO bills (id, restaurant_id, dining_session_id, bill_number, status, tax_rate_bps, tax_inclusive)
           VALUES (?, ?, ?, ?, 'open', ?, ?)`
        ).run(
          generateId("bill"),
          staff.restaurantId,
          newSessionId,
          billNum,
          settings?.tax_rate_bps ?? 500,
          settings?.tax_inclusive ?? 0
        );

        writeAuditLog(tx, {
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
        const session = tx
          .prepare(`SELECT * FROM dining_sessions WHERE id = ? AND restaurant_id = ?`)
          .get(sessionId, staff.restaurantId) as { id: string; status: string } | undefined;

        if (!session) {
          return { error: jsonError(404, "SESSION_NOT_FOUND", "Dining session not found.") };
        }
        if (session.status === "closed") {
          return { sessionId, status: "closed" };
        }

        // Prevent closing a table with unpaid confirmed items unless settled or force-closed with 0 billable total
        const bill = tx
          .prepare(`SELECT status, total_paise FROM bills WHERE dining_session_id = ?`)
          .get(sessionId) as { status: string; total_paise: number };

        if (bill.total_paise > 0 && bill.status !== "settled" && !body?.forceClose) {
          return {
            error: jsonError(
              409,
              "BILL_UNSETTLED",
              "Record counter settlement before closing a session with a non-zero bill."
            ),
          };
        }

        affectedSessionId = sessionId;
        tx.prepare(
          `UPDATE dining_sessions
           SET status = 'closed', closed_by_staff_id = ?, closed_at = datetime('now')
           WHERE id = ?`
        ).run(staff.staffId, sessionId);

        // Revoke active member tokens for clean session isolation
        tx.prepare(
          `UPDATE dining_session_members SET revoked_at = datetime('now') WHERE dining_session_id = ? AND revoked_at IS NULL`
        ).run(sessionId);

        writeAuditLog(tx, {
          restaurantId: staff.restaurantId,
          actorType: "staff",
          actorId: staff.staffId,
          action: "session.closed",
          entityType: "dining_session",
          entityId: sessionId,
        });

        return { sessionId, status: "closed" };
      }

      // reopen
      if (!sessionId) {
        return { error: jsonError(400, "SESSION_REQUIRED", "sessionId is required to reopen.") };
      }
      const session = tx
        .prepare(`SELECT * FROM dining_sessions WHERE id = ? AND restaurant_id = ?`)
        .get(sessionId, staff.restaurantId) as { id: string; status: string } | undefined;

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
      tx.prepare(
        `UPDATE dining_sessions
         SET status = 'open', reopened_count = reopened_count + 1
         WHERE id = ?`
      ).run(sessionId);
      tx.prepare(
        `UPDATE bills SET status = 'open', updated_at = datetime('now') WHERE dining_session_id = ? AND status != 'settled'`
      ).run(sessionId);

      writeAuditLog(tx, {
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
