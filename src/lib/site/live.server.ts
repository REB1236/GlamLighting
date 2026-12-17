// Keeps this server instance in sync with the back-office: edited products, brand pages and home content.
// Checked at most every few seconds per instance; every save bumps catalog_version so all instances reload.
import { brands } from "@/glam-catalog";

import { applyOverrides, type OverrideRow } from "../catalog.server";
import { getDb } from "../platform/db.server";
import { type BrandContent, DEFAULT_HOME, type HomeContent, mergeHome } from "./content";

const DEFAULT_BRANDS = brands.map((b) => ({ ...b }));
let home: HomeContent = DEFAULT_HOME;

export interface SeoEntry {
  title?: string;
  description?: string;
}
export interface SeoContent {
  home?: SeoEntry;
  journal?: SeoEntry;
  brands?: Record<string, SeoEntry>;
}
let seo: SeoContent = {};
let version = "";
let checkedAt = 0;
let loading: Promise<void> | null = null;

function applyBrands(stored: Partial<BrandContent>[]) {
  const bySlug = new Map(stored.map((b) => [b.slug, b]));
  const next = DEFAULT_BRANDS.map((d, i) => {
    const o = bySlug.get(d.slug) ?? {};
    return {
      ...d,
      card: o.card || d.card,
      credit: o.credit ?? d.credit,
      hero: o.hero ?? d.hero,
      heroAlt: o.heroAlt ?? d.heroAlt,
      intro: o.intro || d.intro,
      origin: o.origin || d.origin,
      position: typeof o.position === "number" ? o.position : i,
      pricing: o.pricing || d.pricing,
    };
  }).sort((a, b) => a.position - b.position);
  brands.length = 0;
  for (const { position: _p, ...b } of next) brands.push({ ...b, hero: b.hero || null, credit: b.credit || null });
}

async function load(force: boolean) {
  const db = getDb();
  if (!db) return;
  const v = (await db.prepare("SELECT value FROM settings WHERE key = 'catalog_version'").first<{ value: string }>())?.value ?? "0";
  if (!force && v === version) return;
  const [rows, content] = await Promise.all([
    db.prepare("SELECT id, data, hidden FROM product_overrides").all<OverrideRow>(),
    db.prepare("SELECT key, value FROM site_content").all<{ key: string; value: string }>(),
  ]);
  applyOverrides(rows.results);
  const get = (k: string) => {
    const r = content.results.find((c) => c.key === k);
    try {
      return r ? JSON.parse(r.value) : null;
    } catch {
      return null;
    }
  };
  home = mergeHome(get("home"));
  seo = (get("seo") as SeoContent | null) ?? {};
  applyBrands((get("brands") as Partial<BrandContent>[] | null) ?? []);
  version = v;
}

/** Call at the start of every request (server.ts). Cheap: one tiny query every few seconds. */
export async function ensureLive(force = false) {
  if (!force && Date.now() - checkedAt < 5000) return;
  checkedAt = Date.now();
  if (!loading)
    loading = load(force)
      .catch((e) => console.error("[live] reload failed", e))
      .finally(() => {
        loading = null;
      });
  await loading;
}

/** After a back-office save: tell every instance to reload, and reload this one now. */
export async function bumpLive() {
  const db = getDb();
  if (!db) return;
  await db
    .prepare("INSERT INTO settings (key, value) VALUES ('catalog_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(String(Date.now()))
    .run();
  await ensureLive(true);
}

export function homeContent() {
  return home;
}

export function defaultBrands() {
  return DEFAULT_BRANDS;
}

export function seoContent() {
  return seo;
}
