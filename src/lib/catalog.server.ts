import raw from "@/data/catalog.json";
import {
  EGLO_UNIVERS,
  brandBySlug,
  brands,
  toCard,
  type GlamCard,
  type GlamProduct,
} from "@/glam-catalog";

/** The catalogue as shipped; changes made in the back-office are applied on top (applyOverrides). */
export const baseProducts = raw as unknown as GlamProduct[];
/** Live catalogue: base products, edited products replaced, new ones added, hidden ones removed. */
export const products: GlamProduct[] = [...baseProducts];
const bySlug = new Map(products.map((p) => [p.slug, p]));
const byId = new Map(products.map((p) => [p.id, p]));

export interface OverrideRow {
  id: number;
  data: string | null;
  hidden: number;
}

export function applyOverrides(rows: OverrideRow[]) {
  const map = new Map<number, GlamProduct>(baseProducts.map((p) => [p.id, p]));
  const added: GlamProduct[] = [];
  for (const r of rows) {
    if (!r.data) continue;
    try {
      const p = JSON.parse(r.data) as GlamProduct;
      if (map.has(r.id)) map.set(r.id, p);
      else {
        map.set(r.id, p);
        added.push(p);
      }
    } catch {
      /* ignore a broken row */
    }
  }
  const hidden = new Set(rows.filter((r) => r.hidden).map((r) => r.id));
  const ordered = [...added.reverse(), ...baseProducts.map((p) => map.get(p.id) as GlamProduct)].filter((p) => !hidden.has(p.id));
  products.length = 0;
  products.push(...ordered);
  bySlug.clear();
  byId.clear();
  for (const p of products) {
    bySlug.set(p.slug, p);
    byId.set(p.id, p);
  }
}

/**
 * Pieces that were listed twice (same Eglo reference under two ids). The copy was removed from the
 * catalogue on 27/11/2026; its old id and address now lead to the piece that was kept.
 */
export const MERGED_PRODUCTS: Record<number, number> = { 183: 179, 186: 180, 209: 197, 423: 795 };

export function productById(id: number) {
  return byId.get(id) ?? byId.get(MERGED_PRODUCTS[id] ?? -1) ?? null;
}

export function productBySlugServer(slug: string) {
  return bySlug.get(slug) ?? null;
}

export function normText(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const PAGE = 48;
/** Above this many pieces a brand page is paginated with type filters. */
const LARGE = 150;

function norm(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function homeData(featuredIds: number[]) {
  return {
    counts: Object.fromEntries(
      brands.map((b) => [
        b.slug,
        products.filter((p) => p.brandSlug === b.slug).length,
      ]),
    ) as Record<string, number>,
    featured: featuredIds.map((id) => byId.get(id))
      .filter((p): p is GlamProduct => Boolean(p))
      .map(toCard),
  };
}

export interface BrandQuery {
  brand: string;
  u?: string;
  type?: string;
  style?: string;
  q?: string;
  sort?: string;
  page?: number;
  min?: number;
  max?: number;
}

/** Words of a search, without "ref", "réf.", "#" or ":" prefixes, accents and case. */
export function searchWords(q: string) {
  return norm(q)
    .replace(/\b(ref|reference|réf)\b\.?\s*:?/g, " ")
    .replace(/[#:]/g, " ")
    .split(/[\s,;]+/)
    .filter(Boolean);
}

/** Everything a client could type to find this product: name, references (variants too), brand, family, finish… */
function haystack(p: GlamProduct) {
  return norm(
    [
      p.name,
      p.ref,
      ...(p.variants ?? []).map((v) => `${v.ref} ${v.label}`),
      p.brand,
      p.type,
      p.collection ?? "",
      p.family ?? "",
      p.finish ?? "",
      p.style ?? "",
      String(p.id),
    ].join(" "),
  );
}

function matches(p: GlamProduct, words: string[]) {
  if (!words.length) return true;
  const hay = haystack(p);
  return words.every((w) => hay.includes(w));
}

/** Best results first: exact reference, then reference start, then name start. */
function relevance(p: GlamProduct, words: string[]) {
  const q = words.join(" ");
  const refs = [p.ref, ...(p.variants ?? []).map((v) => v.ref)].map((r) => norm(r));
  if (refs.includes(q)) return 0;
  if (refs.some((r) => r.startsWith(q))) return 1;
  if (norm(p.name).startsWith(q)) return 2;
  if (norm(p.name).includes(q)) return 3;
  return 4;
}

/** Search across every brand, for the site search page. */
export function searchProducts(q: string, limit = 96) {
  const words = searchWords(q);
  if (!words.length) return { count: 0, items: [] as GlamCard[] };
  const found = products.filter((p) => matches(p, words));
  found.sort((a, b) => relevance(a, words) - relevance(b, words) || (a.brandSlug === "eglo" ? 1 : 0) - (b.brandSlug === "eglo" ? 1 : 0));
  return { count: found.length, items: found.slice(0, limit).map(toCard) };
}

const STYLE_ORDER = [
  "Vintage",
  "Cristal et design",
  "Abat-jour textile",
  "Lamelles de bois",
  "Lustres en verre",
  "Salle de bain",
  "Connecté",
];

function priceValue(p: GlamProduct) {
  if (!p.price) return Number.POSITIVE_INFINITY;
  const n = Number(p.price.replace(/[^0-9,]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
}

function count<T>(items: T[], key: (t: T) => string | undefined) {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = key(it);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export function brandPage(query: BrandQuery) {
  const brand = brandBySlug(query.brand);
  if (!brand) return null;
  const list = products.filter((p) => p.brandSlug === brand.slug);
  const facetMap = new Map<string, number>();
  for (const p of list) facetMap.set(p.type, (facetMap.get(p.type) ?? 0) + 1);
  const facets = [...facetMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ count, name }));

  if (list.length <= LARGE) {
    const groups = new Map<string, GlamCard[]>();
    for (const p of list) {
      const key = (brand.groupBy === "collection" ? p.collection : null) ?? p.type;
      groups.set(key, [...(groups.get(key) ?? []), toCard(p)]);
    }
    return {
      brand,
      facets,
      groups: [...groups.entries()]
        .sort((a, b) => b[1].length - a[1].length)
        .map(([name, items]) => ({ items, name })),
      list: null,
      tiles: null,
      total: list.length,
    };
  }

  const univers = EGLO_UNIVERS;
  const typeRank = new Map<string, number>();
  univers.forEach((u, i) =>
    u.types.forEach((t, j) => typeRank.set(t, i * 100 + j)),
  );
  const current = univers.find((u) => u.slug === query.u) ?? null;
  const tiles = univers.map((u) => {
    const cover = list.find((p) => p.id === u.cover);
    return {
      count: list.filter((p) => u.types.includes(p.type)).length,
      img: cover ? toCard(cover).img : null,
      name: u.name,
      slug: u.slug,
    };
  });

  let found = current ? list.filter((p) => current.types.includes(p.type)) : list;
  const typeCounts = count(found, (p) => p.type);
  const types = (current ? current.types : [...typeCounts.keys()])
    .filter((t) => typeCounts.has(t))
    .map((name) => ({ count: typeCounts.get(name) ?? 0, name }));
  const type = query.type && typeCounts.has(query.type) ? query.type : "";
  if (type) found = found.filter((p) => p.type === type);
  const styleCounts = count(found, (p) => p.style);
  const styles = STYLE_ORDER.filter((n) => styleCounts.has(n)).map((name) => ({
    count: styleCounts.get(name) ?? 0,
    name,
  }));
  const style = query.style && styleCounts.has(query.style) ? query.style : "";
  if (style) found = found.filter((p) => p.style === style);
  const words = query.q ? searchWords(query.q) : [];
  if (words.length) found = found.filter((p) => matches(p, words));
  const prices = list.map(priceValue).filter((n) => Number.isFinite(n));
  const priceRange = prices.length ? { max: Math.ceil(Math.max(...prices)), min: Math.floor(Math.min(...prices)) } : null;
  const min = query.min != null && query.min > 0 ? query.min : null;
  const max = query.max != null && query.max > 0 ? query.max : null;
  if (min != null) found = found.filter((p) => priceValue(p) >= min);
  if (max != null) found = found.filter((p) => priceValue(p) <= max);
  const sort =
    query.sort === "prix" || query.sort === "prix-desc" ? query.sort : "";
  found = [...found].sort((a, b) => {
    if (words.length && !sort) return relevance(a, words) - relevance(b, words);
    if (sort === "prix") return priceValue(a) - priceValue(b);
    if (sort === "prix-desc") {
      const pa = priceValue(a);
      const pb = priceValue(b);
      return (Number.isFinite(pb) ? pb : -1) - (Number.isFinite(pa) ? pa : -1);
    }
    return (
      (typeRank.get(a.type) ?? 9999) - (typeRank.get(b.type) ?? 9999) ||
      (a.family ?? a.name).localeCompare(b.family ?? b.name, "fr") ||
      priceValue(a) - priceValue(b)
    );
  });
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const page = Math.min(Math.max(1, query.page ?? 1), pages);
  return {
    brand,
    facets,
    groups: null,
    list: {
      count: found.length,
      items: found.slice((page - 1) * PAGE, page * PAGE).map(toCard),
      max,
      min,
      page,
      pages,
      priceRange,
      q: query.q ?? "",
      sort,
      style,
      styles,
      type,
      types,
      u: current?.slug ?? "",
      uName: current?.name ?? "",
    },
    tiles,
    total: list.length,
  };
}

/** Price written on the site, as a number (Eglo only shows prices). */
export function priceAmount(p: { price: string | null }) {
  if (!p.price) return null;
  const n = Number(p.price.replace(/[^0-9,]/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

let seoIndex: { size: number; names: Map<string, number>; descs: Map<string, number> } | null = null;

function seoCounts() {
  if (seoIndex && seoIndex.size === products.length) return seoIndex;
  const names = new Map<string, number>();
  const descs = new Map<string, number>();
  for (const p of products) {
    const n = norm(`${p.brand} ${p.name}`);
    names.set(n, (names.get(n) ?? 0) + 1);
    const d = norm(p.desc.join(" ").slice(0, 120));
    if (d) descs.set(d, (descs.get(d) ?? 0) + 1);
  }
  seoIndex = { descs, names, size: products.length };
  return seoIndex;
}

function clipText(text: string, max: number) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).replace(/[,;:.\s]+$/, "")}…`;
}

/**
 * Title and description for Google, unique for every product: when several pieces share a name
 * (finishes, sizes), the reference is added. Only facts from the product sheet are used.
 */
export function productSeo(p: GlamProduct) {
  const counts = seoCounts();
  const shared = (counts.names.get(norm(`${p.brand} ${p.name}`)) ?? 0) > 1;
  const type = p.type;
  const ref = (p.ref ?? "").trim();
  const head = shared && ref ? `${p.name} réf. ${ref}` : p.name;
  let title = `${head} · ${type} ${p.brand} | GLAM lighting`;
  if (title.length > 65) title = `${head} · ${type} ${p.brand}`;
  if (title.length > 70) title = `${head} · ${p.brand}`;
  const amount = priceAmount(p);
  const tail = [
    // Some pieces have no reference in the catalogue: name them by type and model instead.
    ref ? `Réf. ${ref}${p.finish ? `, ${p.finish}` : ""}.` : `${type} ${p.name}${p.finish ? `, ${p.finish}` : ""}.`,
    amount ? `Prix : ${p.price}.` : null,
    "Showroom GLAM lighting, Agdal, Rabat.",
  ]
    .filter(Boolean)
    .join(" ");
  const text = p.desc.join(" ").trim() || `${type} ${p.name} de ${p.brand}${p.collection ? `, collection ${p.collection}` : ""}.`;
  const room = Math.max(60, 158 - tail.length - 1);
  return { description: `${clipText(text, room)} ${tail}`, title };
}

/**
 * The catalogue holds a few pieces twice (same brand, reference and finish under two ids).
 * Both pages stay online; the copy points Google to the first one and leaves the sitemap.
 */
export function duplicateOf(p: GlamProduct): GlamProduct | null {
  const key = norm(`${p.brandSlug} ${p.ref} ${p.finish ?? ""} ${p.name}`);
  for (const o of products) {
    if (o.id >= p.id) continue;
    if (norm(`${o.brandSlug} ${o.ref} ${o.finish ?? ""} ${o.name}`) === key) return o;
  }
  return null;
}

export function productPage(slug: string) {
  const p = bySlug.get(slug);
  if (!p) return null;
  const same = products.filter(
    (o) =>
      o.id !== p.id &&
      o.brandSlug === p.brandSlug &&
      (p.family
        ? o.family === p.family
        : p.collection
          ? o.collection === p.collection
          : o.type === p.type),
  );
  const rest = products.filter(
    (o) =>
      o.id !== p.id &&
      o.brandSlug === p.brandSlug &&
      o.type === p.type &&
      !same.includes(o),
  );
  const title = p.family && same.length
    ? `Collection ${p.family}`
    : p.collection && same.length
      ? `Collection ${p.collection}`
      : `Aussi chez ${p.brand}`;
  return {
    product: p,
    related: [...same, ...rest].slice(0, 8).map(toCard),
    relatedTitle: title,
    seo: { ...productSeo(p), canonical: duplicateOf(p)?.slug ?? p.slug },
  };
}


/* ---------- categories shared by the brands ---------- */

const BRAND_ORDER = ["masiero", "il-pezzo-mancante", "slamp", "iris-cristal", "eglo"];

export function categoriesIndex(cats: { slug: string; name: string; lead: string; types: string[] }[]) {
  return cats
    .map((c) => {
      const list = products.filter((p) => c.types.includes(p.type));
      const cover = [...list].sort((a, b) => BRAND_ORDER.indexOf(a.brandSlug) - BRAND_ORDER.indexOf(b.brandSlug))[0];
      return {
        brands: BRAND_ORDER.filter((b) => list.some((p) => p.brandSlug === b)).map((b) => brandBySlug(b)?.name ?? b),
        count: list.length,
        img: cover ? toCard(cover).img : null,
        lead: c.lead,
        name: c.name,
        slug: c.slug,
      };
    })
    .filter((c) => c.count > 0);
}

export function categoryPage(cat: { slug: string; name: string; lead: string; types: string[] }, q: { brand?: string; page?: number; sort?: string }) {
  const all = products.filter((p) => cat.types.includes(p.type));
  if (!all.length) return null;
  const brandsIn = BRAND_ORDER.filter((b) => all.some((p) => p.brandSlug === b)).map((b) => ({
    count: all.filter((p) => p.brandSlug === b).length,
    name: brandBySlug(b)?.name ?? b,
    slug: b,
  }));
  const brand = q.brand && brandsIn.some((b) => b.slug === q.brand) ? q.brand : "";
  let found = brand ? all.filter((p) => p.brandSlug === brand) : all;
  const sort = q.sort === "prix" || q.sort === "prix-desc" ? q.sort : "";
  found = [...found].sort((a, b) => {
    if (sort === "prix") return priceValue(a) - priceValue(b);
    if (sort === "prix-desc") {
      const pa = priceValue(a);
      const pb = priceValue(b);
      return (Number.isFinite(pb) ? pb : -1) - (Number.isFinite(pa) ? pa : -1);
    }
    // Édition brands first, so Eglo's large catalogue does not hide them.
    return BRAND_ORDER.indexOf(a.brandSlug) - BRAND_ORDER.indexOf(b.brandSlug);
  });
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const page = Math.min(Math.max(1, q.page ?? 1), pages);
  const types = cat.types
    .map((t) => ({ count: all.filter((p) => p.type === t).length, name: t }))
    .filter((t) => t.count > 0);
  return {
    brand,
    brands: brandsIn,
    category: { lead: cat.lead, name: cat.name, slug: cat.slug },
    count: found.length,
    items: found.slice((page - 1) * PAGE, page * PAGE).map(toCard),
    page,
    pages,
    sort,
    total: all.length,
    types,
  };
}

export function brandsIndex() {
  return brands.map((b) => {
      const list = products.filter((p) => p.brandSlug === b.slug);
      return { card: b.card, count: list.length, heroAlt: b.heroAlt, intro: b.intro, name: b.name, origin: b.origin, pricing: b.pricing, slug: b.slug };
    });
}
