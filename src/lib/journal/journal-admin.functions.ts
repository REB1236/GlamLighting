import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { normText, productById, products } from "../catalog.server";
import { assertSameOrigin, requireAdmin, requireStaff } from "../pro/auth.server";
import { all, clean, first, ProError, run } from "../pro/db.server";
import { bodySchema, parseBody, readingMinutes, slugify } from "./types";

const id = z.number().int().positive();
const text = (max: number) => z.string().trim().max(max);
const opt = (max: number) => z.string().trim().max(max).optional().nullable();
const slugRule = z
  .string()
  .trim()
  .min(2, "Adresse trop courte.")
  .max(90)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "L'adresse ne peut contenir que des minuscules, des chiffres et des tirets.");
const imgPath = z
  .string()
  .trim()
  .max(600)
  .refine((v) => v === "" || v.startsWith("/") || /^https:\/\//.test(v), "Adresse d'image invalide.");

function productLite(pid: number) {
  const p = productById(pid);
  if (!p) return null;
  const im = p.images[p.cardImg ?? 0] ?? p.images[0];
  return { brand: p.brand, id: p.id, img: im?.s ?? null, name: p.name, ref: p.ref, slug: p.slug };
}

async function uniqueSlug(base: string, exceptId = 0) {
  let s = slugify(base) || "article";
  let i = 2;
  while (await first("SELECT id FROM journal_articles WHERE slug = ? AND id != ?", s, exceptId)) s = `${slugify(base)}-${i++}`;
  return s;
}

/* ---------- articles ---------- */

export const adminJournalListFn = createServerFn({ method: "GET" })
  .validator(z.object({ category: z.string().max(60).optional(), q: z.string().max(80).optional(), status: z.string().max(20).optional() }))
  .handler(async ({ data }) => {
    await requireStaff("marketing");
    const where: string[] = [];
    const args: (string | number)[] = [];
    if (data.category) {
      where.push("a.category = ?");
      args.push(data.category);
    }
    if (data.status === "draft") where.push("a.status = 'draft'");
    if (data.status === "published") where.push("a.status = 'published' AND (a.publish_at IS NULL OR a.publish_at <= datetime('now'))");
    if (data.status === "scheduled") where.push("a.status = 'published' AND a.publish_at > datetime('now')");
    if (data.q) {
      where.push("(a.title LIKE ? OR a.slug LIKE ?)");
      args.push(`%${data.q}%`, `%${data.q}%`);
    }
    const rows = await all<{
      id: number;
      slug: string;
      title: string;
      category: string;
      category_name: string;
      status: string;
      publish_at: string | null;
      updated_at: string;
      featured: number;
      cover: string | null;
      author: string | null;
      views: number;
      clicks: number;
      shares: number;
      inquiries: number;
      scheduled: number;
    }>(
      `SELECT a.id, a.slug, a.title, a.category, c.name AS category_name, a.status, a.publish_at, a.updated_at, a.featured, a.cover, au.name AS author,
         CASE WHEN a.status = 'published' AND a.publish_at > datetime('now') THEN 1 ELSE 0 END AS scheduled,
         COALESCE((SELECT SUM(n) FROM journal_events e WHERE e.article_id = a.id AND e.kind = 'view'), 0) AS views,
         COALESCE((SELECT SUM(n) FROM journal_events e WHERE e.article_id = a.id AND e.kind = 'product'), 0) AS clicks,
         COALESCE((SELECT SUM(n) FROM journal_events e WHERE e.article_id = a.id AND e.kind = 'share'), 0) AS shares,
         COALESCE((SELECT SUM(n) FROM journal_events e WHERE e.article_id = a.id AND e.kind = 'inquiry'), 0) AS inquiries
       FROM journal_articles a JOIN journal_categories c ON c.slug = a.category LEFT JOIN journal_authors au ON au.id = a.author_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY CASE WHEN a.status = 'draft' THEN 0 ELSE 1 END, COALESCE(a.publish_at, a.updated_at) DESC LIMIT 300`,
      ...args,
    );
    const cats = await all<{ slug: string; name: string }>("SELECT slug, name FROM journal_categories ORDER BY position, name");
    return { articles: rows, categories: cats };
  });

export const adminJournalCreateFn = createServerFn({ method: "POST" })
  .validator(z.object({ title: text(200).min(2, "Indiquez un titre.") }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    const cat = await first<{ slug: string }>("SELECT slug FROM journal_categories ORDER BY position LIMIT 1");
    if (!cat) throw new ProError("Créez d'abord une rubrique.");
    const author = await first<{ id: number }>("SELECT id FROM journal_authors ORDER BY id LIMIT 1");
    const r = await run(
      "INSERT INTO journal_articles (slug, title, category, author_id, body, status) VALUES (?, ?, ?, ?, '[]', 'draft')",
      await uniqueSlug(data.title),
      data.title,
      cat.slug,
      author?.id ?? null,
    );
    return { id: r.id };
  });

export const adminJournalGetFn = createServerFn({ method: "GET" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    await requireStaff("marketing");
    const a = await first<{
      id: number;
      slug: string;
      title: string;
      subtitle: string | null;
      excerpt: string | null;
      category: string;
      author_id: number | null;
      dossier_id: number | null;
      cover: string | null;
      cover_alt: string | null;
      cover_credit: string | null;
      body: string;
      status: string;
      publish_at: string | null;
      featured: number;
      layout: string;
      seo_title: string | null;
      seo_description: string | null;
      og_image: string | null;
      created_at: string;
      updated_at: string;
    }>("SELECT * FROM journal_articles WHERE id = ?", data.id);
    if (!a) throw new ProError("Article introuvable.", "notfound");
    const [pids, cats, authors, dossiers, stats] = await Promise.all([
      all<{ product_id: number }>("SELECT product_id FROM journal_article_products WHERE article_id = ? ORDER BY position", a.id),
      all<{ slug: string; name: string }>("SELECT slug, name FROM journal_categories ORDER BY position, name"),
      all<{ id: number; name: string }>("SELECT id, name FROM journal_authors ORDER BY name"),
      all<{ id: number; title: string }>("SELECT id, title FROM journal_dossiers ORDER BY position, title"),
      all<{ kind: string; n: number }>("SELECT kind, SUM(n) AS n FROM journal_events WHERE article_id = ? GROUP BY kind", a.id),
    ]);
    const body = parseBody(a.body);
    const inlineIds = body.flatMap((b) => (b.t === "products" ? b.ids : []));
    const lite: Record<number, ReturnType<typeof productLite>> = {};
    for (const pid of [...pids.map((p) => p.product_id), ...inlineIds]) lite[pid] = productLite(pid);
    return {
      article: { ...a, body, products: pids.map((p) => p.product_id) },
      authors,
      categories: cats,
      dossiers,
      products: lite,
      stats: Object.fromEntries(stats.map((s) => [s.kind, s.n])) as Record<string, number>,
    };
  });

export const adminJournalSaveFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      author_id: id.nullable().optional(),
      body: bodySchema,
      category: z.string().trim().min(1).max(60),
      cover: imgPath.optional().nullable(),
      cover_alt: opt(240),
      cover_credit: opt(160),
      dossier_id: id.nullable().optional(),
      excerpt: opt(700),
      featured: z.boolean(),
      id,
      layout: z.enum(["full", "split"]),
      og_image: imgPath.optional().nullable(),
      products: z.array(z.number().int().positive()).max(24),
      publish_at: z.string().trim().max(30).optional().nullable(),
      seo_description: opt(320),
      seo_title: opt(160),
      slug: slugRule,
      status: z.enum(["draft", "published"]),
      subtitle: opt(300),
      title: text(200).min(2, "Indiquez un titre."),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    if (await first("SELECT id FROM journal_articles WHERE slug = ? AND id != ?", data.slug, data.id))
      throw new ProError("Cette adresse est déjà utilisée par un autre article.");
    if (!(await first("SELECT slug FROM journal_categories WHERE slug = ?", data.category))) throw new ProError("Rubrique inconnue.");
    let publishAt: string | null = null;
    if (data.publish_at) {
      const d = new Date(data.publish_at);
      if (Number.isNaN(d.getTime())) throw new ProError("Date de publication invalide.");
      publishAt = d.toISOString().slice(0, 19).replace("T", " ");
    }
    if (data.status === "published" && !publishAt) publishAt = new Date().toISOString().slice(0, 19).replace("T", " ");
    if (data.status === "published") {
      if (!data.cover) throw new ProError("Ajoutez une photographie de couverture avant de publier.");
      if (!data.body.length) throw new ProError("L'article est vide.");
    }
    for (const pid of data.products) if (!productById(pid)) throw new ProError(`Produit introuvable : ${pid}.`);
    if (data.featured) await run("UPDATE journal_articles SET featured = 0 WHERE id != ?", data.id);
    await run(
      `UPDATE journal_articles SET slug = ?, title = ?, subtitle = ?, excerpt = ?, category = ?, author_id = ?, dossier_id = ?, cover = ?, cover_alt = ?,
         cover_credit = ?, body = ?, status = ?, publish_at = ?, featured = ?, layout = ?, seo_title = ?, seo_description = ?, og_image = ?, updated_at = datetime('now')
       WHERE id = ?`,
      data.slug,
      data.title,
      clean(data.subtitle, 300),
      clean(data.excerpt, 700),
      data.category,
      data.author_id ?? null,
      data.dossier_id ?? null,
      clean(data.cover, 600),
      clean(data.cover_alt, 240),
      clean(data.cover_credit, 160),
      JSON.stringify(data.body),
      data.status,
      publishAt,
      data.featured ? 1 : 0,
      data.layout,
      clean(data.seo_title, 160),
      clean(data.seo_description, 320),
      clean(data.og_image, 600),
      data.id,
    );
    await run("DELETE FROM journal_article_products WHERE article_id = ?", data.id);
    for (const [i, pid] of [...new Set(data.products)].entries())
      await run("INSERT INTO journal_article_products (article_id, product_id, position) VALUES (?, ?, ?)", data.id, pid, i);
    return { minutes: readingMinutes(data.body, data.excerpt), ok: true };
  });

export const adminJournalDeleteFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    await run("DELETE FROM journal_article_products WHERE article_id = ?", data.id);
    await run("DELETE FROM journal_events WHERE article_id = ?", data.id);
    await run("DELETE FROM journal_articles WHERE id = ?", data.id);
    return { ok: true };
  });

export const adminJournalProductSearchFn = createServerFn({ method: "GET" })
  .validator(z.object({ q: z.string().trim().max(80) }))
  .handler(async ({ data }) => {
    await requireStaff("marketing");
    const q = normText(data.q);
    if (q.length < 2) return [];
    const words = q.split(" ").filter(Boolean);
    const hits = products.filter((p) => {
      const hay = normText(`${p.name} ${p.brand} ${p.ref} ${p.collection ?? ""} ${p.type} ${p.id}`);
      return words.every((w) => hay.includes(w));
    });
    hits.sort((a, b) => (a.brandSlug === "eglo" ? 1 : 0) - (b.brandSlug === "eglo" ? 1 : 0));
    return hits.slice(0, 16).map((p) => productLite(p.id)!);
  });

export const adminJournalMediaFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("media");
  return all<{ id: number; filename: string; mime: string | null; size: number | null; created_at: string }>(
    "SELECT id, filename, mime, size, created_at FROM journal_media ORDER BY id DESC LIMIT 60",
  );
});

/* ---------- categories, authors, dossiers ---------- */

export const adminJournalSettingsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("marketing");
  const [categories, authors, dossiers] = await Promise.all([
    all<{ slug: string; name: string; kicker: string | null; description: string | null; cover: string | null; position: number; seo_title: string | null; seo_description: string | null; n: number }>(
      "SELECT c.*, (SELECT COUNT(*) FROM journal_articles a WHERE a.category = c.slug) AS n FROM journal_categories c ORDER BY position, name",
    ),
    all<{ id: number; name: string; role: string | null; bio: string | null; n: number }>(
      "SELECT au.*, (SELECT COUNT(*) FROM journal_articles a WHERE a.author_id = au.id) AS n FROM journal_authors au ORDER BY name",
    ),
    all<{ id: number; slug: string; title: string; kicker: string | null; description: string | null; cover: string | null; position: number; published: number; n: number }>(
      "SELECT d.*, (SELECT COUNT(*) FROM journal_articles a WHERE a.dossier_id = d.id) AS n FROM journal_dossiers d ORDER BY position, title",
    ),
  ]);
  return { authors, categories, dossiers };
});

export const adminSaveCategoryFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      cover: imgPath.optional().nullable(),
      description: opt(500),
      isNew: z.boolean(),
      kicker: opt(60),
      name: text(80).min(2, "Indiquez un nom."),
      position: z.number().int().min(0).max(999),
      seo_description: opt(320),
      seo_title: opt(160),
      slug: slugRule,
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    const exists = await first("SELECT slug FROM journal_categories WHERE slug = ?", data.slug);
    if (data.isNew && exists) throw new ProError("Cette adresse de rubrique existe déjà.");
    if (!data.isNew && !exists) throw new ProError("Rubrique introuvable.");
    if (data.isNew)
      await run(
        "INSERT INTO journal_categories (slug, name, kicker, description, cover, position, seo_title, seo_description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        data.slug,
        data.name,
        clean(data.kicker),
        clean(data.description),
        clean(data.cover),
        data.position,
        clean(data.seo_title),
        clean(data.seo_description),
      );
    else
      await run(
        "UPDATE journal_categories SET name = ?, kicker = ?, description = ?, cover = ?, position = ?, seo_title = ?, seo_description = ? WHERE slug = ?",
        data.name,
        clean(data.kicker),
        clean(data.description),
        clean(data.cover),
        data.position,
        clean(data.seo_title),
        clean(data.seo_description),
        data.slug,
      );
    return { ok: true };
  });

export const adminDeleteCategoryFn = createServerFn({ method: "POST" })
  .validator(z.object({ slug: z.string().max(90) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    if (await first("SELECT id FROM journal_articles WHERE category = ?", data.slug))
      throw new ProError("Cette rubrique contient des articles : déplacez-les avant de la supprimer.");
    await run("DELETE FROM journal_categories WHERE slug = ?", data.slug);
    return { ok: true };
  });

export const adminSaveAuthorFn = createServerFn({ method: "POST" })
  .validator(z.object({ bio: opt(800), id: id.optional(), name: text(120).min(2, "Indiquez un nom."), role: opt(120) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    if (data.id) await run("UPDATE journal_authors SET name = ?, role = ?, bio = ? WHERE id = ?", data.name, clean(data.role), clean(data.bio), data.id);
    else await run("INSERT INTO journal_authors (name, role, bio) VALUES (?, ?, ?)", data.name, clean(data.role), clean(data.bio));
    return { ok: true };
  });

export const adminDeleteAuthorFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    await run("UPDATE journal_articles SET author_id = NULL WHERE author_id = ?", data.id);
    await run("DELETE FROM journal_authors WHERE id = ?", data.id);
    return { ok: true };
  });

export const adminSaveDossierFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      cover: imgPath.optional().nullable(),
      description: opt(600),
      id: id.optional(),
      kicker: opt(60),
      position: z.number().int().min(0).max(999),
      published: z.boolean(),
      slug: slugRule,
      title: text(160).min(2, "Indiquez un titre."),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    if (await first("SELECT id FROM journal_dossiers WHERE slug = ? AND id != ?", data.slug, data.id ?? 0))
      throw new ProError("Cette adresse de dossier existe déjà.");
    const args = [data.slug, data.title, clean(data.kicker), clean(data.description), clean(data.cover), data.position, data.published ? 1 : 0] as const;
    if (data.id)
      await run("UPDATE journal_dossiers SET slug = ?, title = ?, kicker = ?, description = ?, cover = ?, position = ?, published = ? WHERE id = ?", ...args, data.id);
    else await run("INSERT INTO journal_dossiers (slug, title, kicker, description, cover, position, published) VALUES (?, ?, ?, ?, ?, ?, ?)", ...args);
    return { ok: true };
  });

export const adminDeleteDossierFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    await run("UPDATE journal_articles SET dossier_id = NULL WHERE dossier_id = ?", data.id);
    await run("DELETE FROM journal_dossiers WHERE id = ?", data.id);
    return { ok: true };
  });

/* ---------- audience and newsletter ---------- */

export const adminJournalStatsFn = createServerFn({ method: "GET" })
  .validator(z.object({ days: z.number().int().min(7).max(365) }))
  .handler(async ({ data }) => {
    await requireStaff("marketing");
    const since = `-${data.days} days`;
    const [daily, perArticle, topProducts, subs, subsCount] = await Promise.all([
      all<{ day: string; views: number; actions: number }>(
        `SELECT day, SUM(CASE WHEN kind = 'view' THEN n ELSE 0 END) AS views, SUM(CASE WHEN kind != 'view' THEN n ELSE 0 END) AS actions
         FROM journal_events WHERE day >= date('now', ?) GROUP BY day ORDER BY day`,
        since,
      ),
      all<{ id: number; slug: string; title: string; category_name: string; views: number; clicks: number; shares: number; inquiries: number }>(
        `SELECT a.id, a.slug, a.title, c.name AS category_name,
           COALESCE(SUM(CASE WHEN e.kind = 'view' THEN e.n END), 0) AS views,
           COALESCE(SUM(CASE WHEN e.kind = 'product' THEN e.n END), 0) AS clicks,
           COALESCE(SUM(CASE WHEN e.kind = 'share' THEN e.n END), 0) AS shares,
           COALESCE(SUM(CASE WHEN e.kind = 'inquiry' THEN e.n END), 0) AS inquiries
         FROM journal_articles a JOIN journal_categories c ON c.slug = a.category
         LEFT JOIN journal_events e ON e.article_id = a.id AND e.day >= date('now', ?)
         WHERE a.status = 'published' GROUP BY a.id ORDER BY views DESC, clicks DESC`,
        since,
      ),
      all<{ product_id: number; n: number }>(
        "SELECT product_id, SUM(n) AS n FROM journal_events WHERE kind = 'product' AND product_id > 0 AND day >= date('now', ?) GROUP BY product_id ORDER BY n DESC LIMIT 10",
        since,
      ),
      all<{ id: number; email: string; source: string | null; created_at: string }>(
        "SELECT id, email, source, created_at FROM newsletter_subscribers WHERE unsubscribed_at IS NULL ORDER BY id DESC LIMIT 2000",
      ),
      first<{ n: number; recent: number }>(
        "SELECT COUNT(*) AS n, SUM(CASE WHEN created_at >= datetime('now', ?) THEN 1 ELSE 0 END) AS recent FROM newsletter_subscribers WHERE unsubscribed_at IS NULL",
        since,
      ),
    ]);
    return {
      daily,
      perArticle,
      subscribers: { list: subs, recent: subsCount?.recent ?? 0, total: subsCount?.n ?? 0 },
      topProducts: topProducts.map((t) => ({ ...productLite(t.product_id), clicks: t.n, id: t.product_id })),
    };
  });

export const adminUnsubscribeFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    await run("UPDATE newsletter_subscribers SET unsubscribed_at = datetime('now') WHERE id = ?", data.id);
    return { ok: true };
  });
