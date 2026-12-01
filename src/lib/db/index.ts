import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { SQLITE_SCHEMA_SQL } from "@/lib/db/schema";
import { seedDatabase } from "@/lib/db/seed";

const globalForDb = globalThis as unknown as {
  __taDb?: DatabaseSync;
  __taDbPath?: string;
};

function resolveDbPath(): string {
  const target = process.env.DATABASE_PATH
    ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
    : path.join(process.cwd(), ".data", "table-assisst.db");
  if (process.env.DATABASE_PATH === ":memory:") {
    return ":memory:";
  }
  const parentDir = path.dirname(target);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }
  return target;
}

export function getDb(): DatabaseSync {
  const targetPath = resolveDbPath();
  if (globalForDb.__taDb && globalForDb.__taDbPath === targetPath) {
    return globalForDb.__taDb;
  }

  const db = new DatabaseSync(targetPath);
  if (targetPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA busy_timeout = 5000;");
  }
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SQLITE_SCHEMA_SQL);
  seedDatabase(db);

  globalForDb.__taDb = db;
  globalForDb.__taDbPath = targetPath;
  return db;
}

export function resetDbForTesting(customPath = ":memory:"): DatabaseSync {
  if (globalForDb.__taDb) {
    try {
      globalForDb.__taDb.close();
    } catch {
      // ignore close errors
    }
  }
  process.env.DATABASE_PATH = customPath;
  globalForDb.__taDb = undefined;
  globalForDb.__taDbPath = undefined;
  return getDb();
}

export function withTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback errors if already rolled back
    }
    throw err;
  }
}
