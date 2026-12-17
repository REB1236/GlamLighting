// Queries for the Inspiration & Journal magazine (server only).
import { toCard } from "@/glam-catalog";

import { productById } from "../catalog.server";
import { all, first } from "../pro/db.server";
import {
  type JArticle,
  type JArticleCard,
  type JCategory,
  type JDossier,
  parseBody,
  readingMinutes,
} from "./types";

/** Published and due: scheduled articles appear on their date. */
export const LIVE = "a.status = 'published' AND (a.publish_at IS NULL OR a.publish_at <= datetime('now'))";

interface Row {
  id: number;
  slug: string;
  title: string;
  subtitle: string | null;
  excerpt: string | null;
  category: string;
  category_name: string;
  cover: string | null;
  cover_alt: string | null;
  publish_at: string | null;
  author: string | null;
  body: string;
  dossier_slug: string | null;
  dossier_title: string | null;
}

const SELECT = `SELECT a.id, a.slug, a.title, a.subtitle, a.excerpt, a.category, c.name AS category_name, a.cover, a.cover_alt,
  COALESCE(a.publish_at, a.created_at) AS publish_at, au.name AS author, a.body, d.slug AS dossier_slug, d.title AS dossier_title
  FROM journal_articles a
  JOIN journal_categories c ON c.slug = a.category
  LEFT JOIN journal_authors au ON au.id = a.author_id
  LEFT JOIN journal_dossiers d ON d.id = a.dossier_id`;
const ORDER = "ORDER BY COALESCE(a.publish_at, a.created_at) DESC, a.id DESC";

function card(r: Row): JArticleCard {
  return {
    author: r.author,
    category: r.category,
    categoryName: r.category_name,
    cover: r.cover,
    coverAlt: r.cover_alt,
    dossier: r.dossier_slug ? { slug: r.dossier_slug, title: r.dossier_title ?? "" } : null,
    excerpt: r.excerpt,
    id: r.id,
    minutes: readingMinutes(parseBody(r.body), r.excerpt),
    publishAt: r.publish_at,
    slug: r.slug,
    subtitle: r.subtitle,
    title: r.title,
  };
}

export async function liveArticles(where = "", args: (string | number)[] = [], limit = 60, offset = 0) {
  const rows = await all<Row>(`${SELECT} WHERE ${LIVE}${where ? ` AND ${where}` : ""} ${ORDER} LIMIT ? OFFSET ?`, ...args, limit, offset);
  return rows.map(card);
}

export async function countLive(where = "", args: (string | number)[] = []) {
  const r = await first<{ n: number }>(`SELECT COUNT(*) AS n FROM journal_articles a WHERE ${LIVE}${where ? ` AND ${where}` : ""}`, ...args);
  return r?.n ?? 0;
}

export async function categories(): Promise<JCategory[]> {
  return all<JCategory>(
    `SELECT c.slug, c.name, c.kicker, c.description, c.cover,
       (SELECT COUNT(*) FROM journal_articles a WHERE a.category = c.slug AND ${LIVE}) AS count
     FROM journal_categories c ORDER BY c.position, c.name`,
  );
}

async function dossierRows() {
  return all<{ id: number; slug: string; title: string; kicker: string | null; description: string | null; cover: string | null }>(
    "SELECT id, slug, title, kicker, description, cover FROM journal_dossiers WHERE published = 1 ORDER BY position, id",
  );
}

export async function magazineHome() {
  const [latest, cats, dossiers] = await Promise.all([liveArticles("", [], 40), categories(), dossierRows()]);
  const featuredRow = await first<{ id: number }>(`SELECT a.id FROM journal_articles a WHERE ${LIVE} AND a.featured = 1 ${ORDER} LIMIT 1`);
  const cover = latest.find((a) => a.id === featuredRow?.id) ?? latest[0] ?? null;
  const rest = latest.filter((a) => a.id !== cover?.id);
  const projects = latest.filter((a) => a.category === "projects-places").slice(0, 3);
  const withArticles: JDossier[] = dossiers
    .map((d) => ({ ...d, articles: latest.filter((a) => a.dossier?.slug === d.slug) }))
    .filter((d) => d.articles.length > 0);
  return { categories: cats, cover, dossiers: withArticles, latest: rest.slice(0, 7), projects };
}

export async function categoryPage(slug: string, page: number) {
  const cat = (await categories()).find((c) => c.slug === slug);
  if (!cat) return null;
  const per = 12;
  const [articles, total, cats] = await Promise.all([
    liveArticles("a.category = ?", [slug], per, (page - 1) * per),
    countLive("a.category = ?", [slug]),
    categories(),
  ]);
  return { articles, categories: cats, category: cat, page, pages: Math.max(1, Math.ceil(total / per)), total };
}

export async function dossierPage(slug: string) {
  const d = (await dossierRows()).find((x) => x.slug === slug);
  if (!d) return null;
  const articles = await liveArticles("a.dossier_id = ?", [d.id], 40);
  // A dossier whose articles are all still drafts stays hidden.
  if (!articles.length) return null;
  const others = [];
  for (const x of await dossierRows())
    if (x.id !== d.id && (await liveArticles("a.dossier_id = ?", [x.id], 1)).length) others.push(x);
  return { categories: await categories(), dossier: { ...d, articles } as JDossier, others };
}

export async function articlePage(slug: string, preview: boolean): Promise<JArticle | null> {
  const r = await first<
    Row & {
      cover_credit: string | null;
      layout: string;
      seo_title: string | null;
      seo_description: string | null;
      og_image: string | null;
      updated_at: string;
      author_role: string | null;
      author_bio: string | null;
      live: number;
    }
  >(
    `SELECT a.id, a.slug, a.title, a.subtitle, a.excerpt, a.category, c.name AS category_name, a.cover, a.cover_alt,
       COALESCE(a.publish_at, a.created_at) AS publish_at, au.name AS author, a.body, d.slug AS dossier_slug, d.title AS dossier_title,
       a.cover_credit, a.layout, a.seo_title, a.seo_description, a.og_image, a.updated_at, au.role AS author_role, au.bio AS author_bio,
       CASE WHEN ${LIVE} THEN 1 ELSE 0 END AS live
     FROM journal_articles a
     JOIN journal_categories c ON c.slug = a.category
     LEFT JOIN journal_authors au ON au.id = a.author_id
     LEFT JOIN journal_dossiers d ON d.id = a.dossier_id
     WHERE a.slug = ?`,
    slug,
  );
  if (!r || (!r.live && !preview)) return null;
  const body = parseBody(r.body);
  const pids = await all<{ product_id: number }>(
    "SELECT product_id FROM journal_article_products WHERE article_id = ? ORDER BY position, product_id",
    r.id,
  );
  const products = pids.map((p) => productById(p.product_id)).filter((p): p is NonNullable<typeof p> => p != null).map(toCard);
  const inline: JArticle["inline"] = {};
  for (const b of body)
    if (b.t === "products")
      for (const id of b.ids) {
        const p = productById(id);
        if (p) inline[id] = toCard(p);
      }
  const same = await liveArticles("a.category = ? AND a.id != ?", [r.category, r.id], 3);
  const more = same.length < 3 ? await liveArticles("a.category != ? AND a.id != ?", [r.category, r.id], 3 - same.length) : [];
  return {
    ...card(r),
    authorBio: r.author_bio,
    authorRole: r.author_role,
    body,
    coverCredit: r.cover_credit,
    inline,
    layout: r.layout === "split" ? "split" : "full",
    ogImage: r.og_image,
    preview: !r.live,
    products,
    related: [...same, ...more],
    seoDescription: r.seo_description,
    seoTitle: r.seo_title,
    updatedAt: r.updated_at,
  };
}

export async function sitemapEntries() {
  const [arts, cats, dossiers] = await Promise.all([
    all<{ slug: string; updated_at: string }>(`SELECT a.slug, a.updated_at FROM journal_articles a WHERE ${LIVE}`),
    all<{ slug: string }>("SELECT slug FROM journal_categories"),
    all<{ slug: string }>(
      `SELECT d.slug FROM journal_dossiers d WHERE d.published = 1 AND EXISTS (SELECT 1 FROM journal_articles a WHERE a.dossier_id = d.id AND ${LIVE})`,
    ),
  ]);
  return { articles: arts, categories: cats, dossiers };
}
