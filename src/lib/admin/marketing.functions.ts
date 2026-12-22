import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { brands } from "@/glam-catalog";

import { products } from "../catalog.server";
import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, clean, first, run } from "../pro/db.server";
import { bumpLive, seoContent, type SeoContent } from "../site/live.server";
import { CAMPAIGN_CHANNELS, CAMPAIGN_STATUS, keysOf } from "./options";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();

export const campaignsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("marketing");
  const rows = await all<{ id: number; name: string; channel: string; status: string; starts_at: string | null; ends_at: string | null; budget: number | null; spent: number | null; goal: string | null; notes: string | null; contacts: number; clients: number; sales: number | null }>(
    `SELECT c.*, (SELECT COUNT(*) FROM contacts k WHERE k.campaign_id = c.id AND k.merged_into IS NULL) AS contacts,
            (SELECT COUNT(*) FROM contacts k WHERE k.campaign_id = c.id AND k.status = 'client' AND k.merged_into IS NULL) AS clients,
            (SELECT SUM(s.total_ttc) FROM sales s JOIN contacts k ON k.id = s.contact_id WHERE k.campaign_id = c.id AND s.status NOT IN ('annulee','transfert')
               AND (c.starts_at IS NULL OR s.sold_at >= c.starts_at)) AS sales
     FROM campaigns c ORDER BY COALESCE(c.starts_at, c.created_at) DESC`,
  );
  const sources = await all<{ source: string | null; n: number; clients: number }>(
    "SELECT source, COUNT(*) AS n, SUM(CASE WHEN status = 'client' THEN 1 ELSE 0 END) AS clients FROM contacts WHERE merged_into IS NULL GROUP BY source ORDER BY n DESC",
  );
  const newsletter = await first<{ n: number }>("SELECT COUNT(*) AS n FROM newsletter_subscribers WHERE unsubscribed_at IS NULL").catch(() => null);
  return { newsletter: newsletter?.n ?? null, rows, sources };
});

export const saveCampaignFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      budget: z.number().min(0).max(1e9).nullable().optional(),
      channel: z.enum(keysOf(CAMPAIGN_CHANNELS)),
      ends_at: date,
      goal: z.string().max(300).optional(),
      id: z.number().int().min(0),
      name: z.string().trim().min(1, "Donnez un nom à la campagne.").max(160),
      notes: z.string().max(4000).optional(),
      spent: z.number().min(0).max(1e9).nullable().optional(),
      starts_at: date,
      status: z.enum(keysOf(CAMPAIGN_STATUS)),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("marketing", "edit");
    const vals = [data.name, data.channel, data.status, data.starts_at ?? null, data.ends_at ?? null, data.budget ?? null, data.spent ?? null, clean(data.goal, 300), clean(data.notes, 4000)] as const;
    if (data.id)
      await run("UPDATE campaigns SET name = ?, channel = ?, status = ?, starts_at = ?, ends_at = ?, budget = ?, spent = ?, goal = ?, notes = ? WHERE id = ?", ...vals, data.id);
    else await run("INSERT INTO campaigns (name, channel, status, starts_at, ends_at, budget, spent, goal, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", ...vals);
    await audit(me, "marketing", data.id ? "Campagne modifiée" : "Campagne créée", data.name);
    return { ok: true };
  });

/* ---------- SEO ---------- */

const entry = z.object({ description: z.string().max(320).optional(), title: z.string().max(120).optional() });

export const seoFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("marketing");
  const seo = seoContent();
  const incomplete = products.filter((p) => !p.desc.length || p.desc.join(" ").length < 80 || p.images.length < 2);
  const byBrand = brands.map((b) => {
    const list = products.filter((p) => p.brandSlug === b.slug);
    return {
      name: b.name,
      noDesc: list.filter((p) => !p.desc.length || p.desc.join(" ").length < 80).length,
      onePhoto: list.filter((p) => p.images.length < 2).length,
      slug: b.slug,
      total: list.length,
    };
  });
  const articles = await all<{ id: number; title: string; slug: string; status: string; seo_title: string | null; seo_description: string | null; excerpt: string | null }>(
    "SELECT id, title, slug, status, seo_title, seo_description, excerpt FROM journal_articles ORDER BY id DESC",
  );
  return {
    articles: articles.map((a) => ({ ...a, missing: !a.seo_description && !a.excerpt })),
    brands: brands.map((b) => ({ intro: b.intro, name: b.name, slug: b.slug })),
    byBrand,
    examples: incomplete.slice(0, 12).map((p) => ({ brand: p.brand, id: p.id, issues: [!p.desc.length || p.desc.join(" ").length < 80 ? "description courte" : null, p.images.length < 2 ? "une seule photo" : null].filter(Boolean), name: p.name })),
    incomplete: incomplete.length,
    products: products.length,
    seo,
  };
});

export const saveSeoFn = createServerFn({ method: "POST" })
  .validator(z.object({ brands: z.record(z.string().max(60), entry), home: entry, journal: entry }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("marketing", "edit");
    const tidy = (e: { title?: string; description?: string }) => ({
      ...(e.title?.trim() ? { title: e.title.trim() } : {}),
      ...(e.description?.trim() ? { description: e.description.trim() } : {}),
    });
    const value: SeoContent = {
      brands: Object.fromEntries(
        Object.entries(data.brands)
          .filter(([slug]) => brands.some((b) => b.slug === slug))
          .map(([slug, e]) => [slug, tidy(e)])
          .filter(([, e]) => Object.keys(e as object).length),
      ),
      home: tidy(data.home),
      journal: tidy(data.journal),
    };
    await run(
      "INSERT INTO site_content (key, value, updated_at) VALUES ('seo', ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
      JSON.stringify(value),
    );
    await bumpLive();
    await audit(me, "marketing", "Référencement modifié");
    return { ok: true };
  });
