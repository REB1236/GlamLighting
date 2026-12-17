// libSQL (Turso) client wrapped in the small D1-style API the site already uses:
// db().prepare(sql).bind(...args).all() / .first() / .run().
// The schema migrations in /migrations are applied automatically on first use.
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

import { type Client, createClient, type InValue } from "@libsql/client";

const MIGRATIONS = import.meta.glob("/migrations/*.sql", { eager: true, import: "default", query: "?raw" }) as Record<string, string>;

type Bind = InValue;

function plain(columns: string[], row: Record<string, unknown> | unknown[]) {
  const o: Record<string, unknown> = {};
  columns.forEach((c, i) => {
    const v = (row as unknown[])[i];
    o[c] = typeof v === "bigint" ? Number(v) : v;
  });
  return o;
}

class Statement {
  constructor(
    private db: Database,
    private sql: string,
    private args: Bind[] = [],
  ) {}
  bind(...args: Bind[]) {
    return new Statement(this.db, this.sql, args.map((a) => (a === undefined ? null : a)));
  }
  async all<T>(): Promise<{ results: T[] }> {
    const r = await this.db.exec(this.sql, this.args);
    return { results: r.rows.map((row) => plain(r.columns, row as unknown as unknown[]) as T) };
  }
  async first<T>(): Promise<T | null> {
    const { results } = await this.all<T>();
    return results[0] ?? null;
  }
  async run() {
    const r = await this.db.exec(this.sql, this.args);
    return { meta: { changes: r.rowsAffected, last_row_id: r.lastInsertRowid != null ? Number(r.lastInsertRowid) : 0 } };
  }
}

export class Database {
  private ready: Promise<void> | null = null;
  constructor(private client: Client) {}
  prepare(sql: string) {
    return new Statement(this, sql);
  }
  async batch(stmts: { sql: string; args: Bind[] }[]) {
    await this.migrate();
    return this.client.batch(stmts, "write");
  }
  async exec(sql: string, args: Bind[]) {
    await this.migrate();
    return this.client.execute({ args, sql });
  }
  migrate() {
    if (!this.ready)
      this.ready = (async () => {
        await this.client.execute("CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))");
        const done = new Set((await this.client.execute("SELECT name FROM _migrations")).rows.map((r) => String(r[0])));
        for (const path of Object.keys(MIGRATIONS).sort()) {
          const name = path.split("/").pop() as string;
          if (done.has(name)) continue;
          await this.client.executeMultiple(MIGRATIONS[path]);
          await this.client.execute({ args: [name], sql: "INSERT OR IGNORE INTO _migrations (name) VALUES (?)" });
        }
      })().catch((e) => {
        this.ready = null;
        throw e;
      });
    return this.ready;
  }
}

export type DbLike = Database;

let instance: Database | null | undefined;

export function getDb(): Database | null {
  if (instance !== undefined) return instance;
  const url = process.env.TURSO_DATABASE_URL ?? process.env.LIBSQL_URL ?? process.env.DATABASE_URL ?? (process.env.VERCEL ? undefined : "file:.data/glam.db");
  if (!url) return (instance = null);
  if (url.startsWith("file:")) mkdirSync(dirname(url.slice(5)) || ".", { recursive: true });
  const authToken = process.env.TURSO_AUTH_TOKEN ?? process.env.LIBSQL_AUTH_TOKEN ?? undefined;
  instance = new Database(createClient({ authToken, url }));
  return instance;
}
