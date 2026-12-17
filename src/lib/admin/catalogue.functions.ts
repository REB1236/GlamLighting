import { createServerFn } from "@tanstack/react-start";

import { brands } from "@/glam-catalog";

import { products } from "../catalog.server";
import { requireStaff } from "../pro/auth.server";
import { all } from "../pro/db.server";

/** Types and collections of the live catalogue, with counts per brand. */
export const categoriesFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("catalogue");
  const types = new Map<string, { n: number; brands: Map<string, number> }>();
  const collections = new Map<string, { brand: string; brandSlug: string; n: number; img: string | null }>();
  for (const p of products) {
    const t = types.get(p.type) ?? { brands: new Map(), n: 0 };
    t.n++;
    t.brands.set(p.brand, (t.brands.get(p.brand) ?? 0) + 1);
    types.set(p.type, t);
    if (p.collection) {
      const key = `${p.brandSlug}|${p.collection}`;
      const c = collections.get(key) ?? { brand: p.brand, brandSlug: p.brandSlug, img: p.images[p.cardImg ?? 0]?.s ?? null, n: 0 };
      c.n++;
      collections.set(key, c);
    }
  }
  return {
    brands: brands.map((b) => ({ n: products.filter((p) => p.brandSlug === b.slug).length, name: b.name, slug: b.slug })),
    collections: [...collections.entries()].map(([k, c]) => ({ ...c, name: k.split("|")[1] })).sort((a, b) => a.brand.localeCompare(b.brand) || b.n - a.n),
    types: [...types.entries()].map(([name, t]) => ({ brands: [...t.brands.entries()].map(([b, n]) => ({ b, n })), n: t.n, name })).sort((a, b) => b.n - a.n),
  };
});

export const adminProjectsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("projets");
  return all<{ id: number; name: string; client: string | null; location: string | null; kind: string | null; budget: string | null; target_date: string | null; status: string; updated_at: string; company: string; items: number; pieces: number | null; quotes: number }>(
    `SELECT p.id, p.name, p.client, p.location, p.kind, p.budget, p.target_date, p.status, p.updated_at, c.name AS company,
            (SELECT COUNT(*) FROM project_items i WHERE i.project_id = p.id) AS items, (SELECT SUM(qty) FROM project_items i WHERE i.project_id = p.id) AS pieces,
            (SELECT COUNT(*) FROM quotes q WHERE q.project_id = p.id) AS quotes
     FROM projects p JOIN companies c ON c.id = p.company_id ORDER BY p.updated_at DESC`,
  );
});
