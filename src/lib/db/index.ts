import { createClient, type Client, type InArgs, type Transaction } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import { SQLITE_SCHEMA_SQL } from "@/lib/db/schema";
import { seedDatabase } from "@/lib/db/seed";

export interface DbRunner {
  queryOne<T = Record<string, unknown>>(sql: string, args?: InArgs): Promise<T | undefined>;
  queryAll<T = Record<string, unknown>>(sql: string, args?: InArgs): Promise<T[]>;
  execute(sql: string, args?: InArgs): Promise<{ rowsAffected: number }>;
}

function makeRunner(executor: Pick<Client, "execute"> | Pick<Transaction, "execute">): DbRunner {
  return {
    async queryOne<T = Record<string, unknown>>(sql: string, args: InArgs = []): Promise<T | undefined> {
      const res = await executor.execute({ sql, args });
      return res.rows[0] as unknown as T | undefined;
    },
    async queryAll<T = Record<string, unknown>>(sql: string, args: InArgs = []): Promise<T[]> {
      const res = await executor.execute({ sql, args });
      return res.rows as unknown as T[];
    },
    async execute(sql: string, args: InArgs = []): Promise<{ rowsAffected: number }> {
      const res = await executor.execute({ sql, args });
      return { rowsAffected: res.rowsAffected };
    },
  };
}

interface DbContext {
  client: Client;
  runner: DbRunner;
  urlKey: string;
}

const globalForDb = globalThis as unknown as {
  __taLibsql?: DbContext;
  __taInitPromise?: Promise<DbContext>;
};

function resolveLibsqlConfig(): { url: string; authToken?: string; isRemote: boolean } {
  const remoteUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (remoteUrl) {
    return {
      url: remoteUrl,
      authToken: process.env.TURSO_AUTH_TOKEN?.trim(),
      isRemote: true,
    };
  }

  const envDbPath = process.env.DATABASE_PATH?.trim();
  if (envDbPath === ":memory:") {
    return { url: ":memory:", isRemote: false };
  }

  let filePath: string;
  if (envDbPath) {
    filePath = path.resolve(process.cwd(), envDbPath);
  } else if (process.env.VERCEL === "1") {
    // Vercel serverless filesystem is read-only outside /tmp
    filePath = "/tmp/table-assisst.db";
  } else {
    filePath = path.join(process.cwd(), ".data", "table-assisst.db");
  }

  const parentDir = path.dirname(filePath);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }

  return {
    url: `file:${filePath}`,
    isRemote: false,
  };
}

async function initDb(): Promise<DbContext> {
  const cfg = resolveLibsqlConfig();
  const urlKey = `${cfg.url}|${cfg.authToken ? "auth" : "noauth"}`;

  if (globalForDb.__taLibsql && globalForDb.__taLibsql.urlKey === urlKey) {
    return globalForDb.__taLibsql;
  }

  const client = createClient({
    url: cfg.url,
    authToken: cfg.authToken,
  });

  if (!cfg.isRemote && cfg.url !== ":memory:") {
    await client.execute("PRAGMA journal_mode = WAL;");
    await client.execute("PRAGMA busy_timeout = 5000;");
  }
  await client.execute("PRAGMA foreign_keys = ON;");
  await client.executeMultiple(SQLITE_SCHEMA_SQL);

  const runner = makeRunner(client);
  await seedDatabase(runner, client);

  const ctx: DbContext = { client, runner, urlKey };
  globalForDb.__taLibsql = ctx;
  return ctx;
}

export async function getDb(): Promise<DbRunner> {
  const cfg = resolveLibsqlConfig();
  const urlKey = `${cfg.url}|${cfg.authToken ? "auth" : "noauth"}`;

  if (globalForDb.__taLibsql && globalForDb.__taLibsql.urlKey === urlKey) {
    return globalForDb.__taLibsql.runner;
  }

  if (!globalForDb.__taInitPromise) {
    globalForDb.__taInitPromise = initDb().finally(() => {
      globalForDb.__taInitPromise = undefined;
    });
  }
  const ctx = await globalForDb.__taInitPromise;
  return ctx.runner;
}

export async function resetDbForTesting(customPath = ":memory:"): Promise<DbRunner> {
  if (globalForDb.__taLibsql) {
    try {
      globalForDb.__taLibsql.client.close();
    } catch {
      // ignore close errors
    }
  }
  delete process.env.TURSO_DATABASE_URL;
  delete process.env.TURSO_AUTH_TOKEN;
  process.env.DATABASE_PATH = customPath;
  globalForDb.__taLibsql = undefined;
  globalForDb.__taInitPromise = undefined;
  return getDb();
}

export async function withTransaction<T>(fn: (tx: DbRunner) => Promise<T>): Promise<T> {
  await getDb();
  const ctx = globalForDb.__taLibsql!;
  const tx = await ctx.client.transaction("write");
  try {
    const runner = makeRunner(tx);
    const result = await fn(runner);
    await tx.commit();
    return result;
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // ignore rollback errors if already closed
    }
    throw err;
  }
}
