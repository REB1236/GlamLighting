import { bindings } from "../bindings.server";

export class ProError extends Error {
  constructor(
    message: string,
    public code: "auth" | "forbidden" | "invalid" | "notfound" | "unavailable" = "invalid",
  ) {
    super(message);
  }
}

export function db() {
  const d = bindings().DB;
  if (!d) throw new ProError("Base de données non configurée : ajoutez une base Turso au projet Vercel.", "unavailable");
  return d;
}

export function storage() {
  const s = bindings().STORAGE;
  if (!s) throw new ProError("Stockage de fichiers non configuré : ajoutez un stockage Blob au projet Vercel.", "unavailable");
  return s;
}

type Bind = string | number | null;

export async function all<T>(sql: string, ...args: Bind[]): Promise<T[]> {
  const r = await db().prepare(sql).bind(...args).all<T>();
  return r.results ?? [];
}

export async function first<T>(sql: string, ...args: Bind[]): Promise<T | null> {
  return (await db().prepare(sql).bind(...args).first<T>()) ?? null;
}

export async function run(sql: string, ...args: Bind[]) {
  const r = await db().prepare(sql).bind(...args).run();
  return { id: Number(r.meta.last_row_id ?? 0), changes: Number(r.meta.changes ?? 0) };
}

/** Several writes in one round trip, applied together (all or nothing). */
export async function batch(stmts: { sql: string; args: Bind[] }[]) {
  if (stmts.length) await db().batch(stmts);
}

/** Next number of a yearly sequence, e.g. DV-2026-0007. */
export async function nextNumber(prefix: string) {
  const year = new Date().getUTCFullYear();
  const name = `${prefix}-${year}`;
  // One statement: two documents created at the same moment never get the same number.
  const row = await first<{ value: number }>(
    "INSERT INTO counters (name, value) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET value = value + 1 RETURNING value",
    name,
  );
  return `${name}-${String(row?.value ?? 1).padStart(4, "0")}`;
}

export function clean(v: unknown, max = 2000): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  return t ? t : null;
}
