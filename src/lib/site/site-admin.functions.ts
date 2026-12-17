import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { sortList } from "../admin/sort-options";

import { brands, type GlamImage, type GlamProduct } from "@/glam-catalog";

import { baseProducts, normText, searchWords, products } from "../catalog.server";
import { liveArticles } from "../journal/journal.server";
import { slugify } from "../journal/types";
import { assertSameOrigin, requireAdmin, requireStaff } from "../pro/auth.server";
import { all, first, ProError, run } from "../pro/db.server";
import { DEFAULT_HOME, mergeHome } from "./content";
import { bumpLive, defaultBrands, homeContent } from "./live.server";

const id = z.number().int().positive();
const NEW_ID_START = 100001;
const base = new Map(baseProducts.map((p) => [p.id, p]));

export function formatPrice(n: number) {
  const [int, dec] = n.toFixed(2).split(".");
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, " ")},${dec} MAD`;
}
export function parsePrice(s: string | null) {
  if (!s) return null;
  const n = Number(s.replace(/[^\d,]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

async function overrides() {
  return all<{ id: number; data: string | null; hidden: number; updated_at: string }>("SELECT id, data, hidden, updated_at FROM product_overrides");
}

function fullProduct(pid: number, rows: { id: number; data: string | null }[]): GlamProduct | null {
  const r = rows.find((x) => x.id === pid);
  if (r?.data) {
    try {
      return JSON.parse(r.data) as GlamProduct;
    } catch {
      /* fall back to the shipped product */
    }
  }
  return base.get(pid) ?? null;
}

/* ---------- products ---------- */

export const adminProductsFn = createServerFn({ method: "GET" })
  .validator(
    z.object({
      brand: z.string().max(40).optional(),
      page: z.number().int().min(1).max(500).optional(),
      q: z.string().max(80).optional(),
      sort: z.string().max(20).optional(),
      status: z.enum(["all", "visible", "hidden", "edited", "new"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    await requireStaff("catalogue");
    const rows = await overrides();
    const ov = new Map(rows.map((r) => [r.id, r]));
    const ids = [...rows.filter((r) => !base.has(r.id)).map((r) => r.id).reverse(), ...baseProducts.map((p) => p.id)];
    let list = ids
      .map((pid) => {
        const p = fullProduct(pid, rows);
        if (!p) return null;
        const o = ov.get(pid);
        const status = !base.has(pid) ? "new" : o?.hidden ? "hidden" : o?.data ? "edited" : "original";
        return { p, status: o?.hidden ? "hidden" : status };
      })
      .filter((x) => x != null);
    if (data.brand) list = list.filter((x) => x.p.brandSlug === data.brand);
    if (data.status === "visible") list = list.filter((x) => x.status !== "hidden");
    if (data.status === "hidden") list = list.filter((x) => x.status === "hidden");
    if (data.status === "edited") list = list.filter((x) => x.status === "edited");
    if (data.status === "new") list = list.filter((x) => x.status === "new");
    if (data.q) {
      const words = searchWords(data.q);
      list = list.filter((x) => {
        const hay = normText(`${x.p.name} ${x.p.brand} ${x.p.ref} ${(x.p.variants ?? []).map((v) => v.ref).join(" ")} ${x.p.type} ${x.p.collection ?? ""} ${x.p.family ?? ""} ${x.p.id}`);
        return words.every((w) => hay.includes(w));
      });
    }
    const priceOf = (x: (typeof list)[number]) => {
      const n = Number((x.p.price ?? "").replace(/[^0-9,]/g, "").replace(",", "."));
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    if (data.sort === "recent") list = sortList(list, (x) => x.p.id, -1);
    if (data.sort === "prix_desc") list = sortList(list, priceOf, -1);
    if (data.sort === "prix_asc") list = sortList(list, priceOf, 1);
    if (data.sort === "stock_desc") list = sortList(list, (x) => x.p.stock ?? null, -1);
    if (data.sort === "nom") list = sortList(list, (x) => x.p.name, 1);
    const per = 50;
    const page = data.page ?? 1;
    return {
      brands: brands.map((b) => ({ name: b.name, slug: b.slug })),
      pages: Math.max(1, Math.ceil(list.length / per)),
      rows: list.slice((page - 1) * per, page * per).map(({ p, status }) => {
        const im = p.images[p.cardImg ?? 0] ?? p.images[0];
        return { brand: p.brand, id: p.id, img: im?.s ?? null, name: p.name, price: p.price, ref: p.ref, slug: p.slug, status, stock: p.stock ?? null, type: p.type };
      }),
      total: list.length,
    };
  });

export const adminProductFn = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.number().int().min(0) }))
  .handler(async ({ data }) => {
    await requireStaff("catalogue");
    const rows = await overrides();
    const isNew = data.id === 0;
    const p = isNew ? null : fullProduct(data.id, rows);
    if (!isNew && !p) throw new ProError("Produit introuvable.", "notfound");
    const o = rows.find((r) => r.id === data.id);
    const all = [...baseProducts, ...products];
    return {
      brands: brands.map((b) => ({ name: b.name, slug: b.slug })),
      collections: [...new Set(all.map((x) => x.collection).filter((x): x is string => !!x))].sort(),
      edited: !!o?.data && base.has(data.id),
      hidden: !!o?.hidden,
      isBase: base.has(data.id),
      price: p ? parsePrice(p.price) : null,
      product: p,
      types: [...new Set(all.map((x) => x.type))].sort(),
    };
  });

const imageSchema = z.object({
  bg: z.enum(["pack", "dark", "cover"]),
  h: z.number().int().positive().max(20000),
  s: z.string().max(600),
  src: z.string().max(600),
  w: z.number().int().positive().max(20000),
});

export const adminProductSaveFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      brandSlug: z.string().min(1).max(40),
      cardImg: z.number().int().min(0).max(40),
      collection: z.string().trim().max(80).nullable(),
      desc: z.array(z.string().trim().max(3000)).max(12),
      fichePdf: z.string().trim().max(600).nullable(),
      finish: z.string().trim().max(120).nullable(),
      hidden: z.boolean(),
      id: z.number().int().min(0),
      images: z.array(imageSchema).max(30),
      /** For each kept image, its index before editing (or -1 for a new photo): keeps finish photos aligned. */
      imageOrigin: z.array(z.number().int().min(-1).max(40)).max(30),
      name: z.string().trim().min(1, "Indiquez le nom du produit.").max(160),
      price: z.number().min(0).max(1e8).nullable(),
      ref: z.string().trim().max(120),
      specs: z.array(z.tuple([z.string().trim().max(80), z.string().trim().max(600)])).max(30),
      stock: z.number().int().min(0).max(100000).nullable(),
      type: z.string().trim().min(1, "Indiquez le type de luminaire.").max(80),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    const brand = brands.find((b) => b.slug === data.brandSlug);
    if (!brand) throw new ProError("Marque inconnue.");
    if (!data.images.length) throw new ProError("Ajoutez au moins une photo.");
    const rows = await overrides();
    let pid = data.id;
    let prev: GlamProduct | null = null;
    if (pid === 0) {
      const maxId = Math.max(NEW_ID_START - 1, ...rows.map((r) => r.id));
      pid = maxId + 1;
    } else {
      prev = fullProduct(pid, rows);
      if (!prev) throw new ProError("Produit introuvable.", "notfound");
    }
    const images: GlamImage[] = data.images.map((im) => ({ ...im }));
    const variants = prev?.variants?.map((v) => {
      if (typeof v.image !== "number") return v;
      const at = data.imageOrigin.indexOf(v.image);
      return at >= 0 ? { ...v, image: at } : { ...v, image: undefined };
    });
    const slugBase = slugify(`${brand.name} ${data.type} ${data.name}`);
    const product: GlamProduct = {
      ...(prev ?? {}),
      brand: brand.name,
      brandSlug: brand.slug,
      cardImg: Math.min(data.cardImg, images.length - 1),
      collection: data.collection || null,
      desc: data.desc.filter(Boolean),
      fiche: data.fichePdf
        ? { ...(prev?.fiche ?? {}), pdf: data.fichePdf, pdfLabel: prev?.fiche?.pdfLabel ?? "Fiche technique (PDF)" }
        : { ...(prev?.fiche ?? {}), pdf: undefined },
      finish: data.finish || undefined,
      id: pid,
      images,
      name: data.name,
      price: data.price != null && data.price > 0 ? formatPrice(data.price) : null,
      ref: data.ref,
      slug: prev?.slug && prev.name === data.name && prev.brandSlug === data.brandSlug ? prev.slug : `${pid}-${slugBase}`,
      specs: data.specs.filter(([k, v]) => k && v),
      stock: data.stock ?? undefined,
      type: data.type,
      variants,
    } as GlamProduct;
    await run(
      `INSERT INTO product_overrides (id, data, hidden, updated_at) VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET data = excluded.data, hidden = excluded.hidden, updated_at = excluded.updated_at`,
      pid,
      JSON.stringify(product),
      data.hidden ? 1 : 0,
    );
    await bumpLive();
    return { id: pid, slug: product.slug };
  });

export const adminProductVisibilityFn = createServerFn({ method: "POST" })
  .validator(z.object({ hidden: z.boolean(), id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    await run(
      `INSERT INTO product_overrides (id, data, hidden) VALUES (?, NULL, ?)
       ON CONFLICT(id) DO UPDATE SET hidden = excluded.hidden, updated_at = datetime('now')`,
      data.id,
      data.hidden ? 1 : 0,
    );
    await run("DELETE FROM product_overrides WHERE id = ? AND data IS NULL AND hidden = 0", data.id);
    await bumpLive();
    return { ok: true };
  });

export const adminProductResetFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    if (base.has(data.id)) await run("DELETE FROM product_overrides WHERE id = ?", data.id);
    else await run("UPDATE product_overrides SET hidden = 1 WHERE id = ?", data.id);
    await bumpLive();
    return { ok: true };
  });

export const adminProductDeleteFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    if (base.has(data.id)) throw new ProError("Les produits d'origine se masquent, ils ne se suppriment pas.");
    await run("DELETE FROM product_overrides WHERE id = ?", data.id);
    await bumpLive();
    return { ok: true };
  });

/* ---------- home page and brands ---------- */

export const adminSiteFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("marques");
  const home = homeContent();
  const brandRows = await first<{ value: string }>("SELECT value FROM site_content WHERE key = 'brands'");
  let storedBrands: Record<string, unknown>[] = [];
  try {
    storedBrands = brandRows ? JSON.parse(brandRows.value) : [];
  } catch {
    storedBrands = [];
  }
  const articles = await liveArticles("", [], 100).catch(() => []);
  const lite = (pid: number) => {
    const p = products.find((x) => x.id === pid) ?? base.get(pid);
    if (!p) return null;
    const im = p.images[p.cardImg ?? 0] ?? p.images[0];
    return { brand: p.brand, id: p.id, img: im?.s ?? null, name: p.name, ref: p.ref, slug: p.slug };
  };
  return {
    articles: articles.map((a) => ({ category: a.categoryName, id: a.id, title: a.title })),
    brands: brands.map((b, i) => ({
      card: b.card,
      credit: b.credit ?? "",
      hero: b.hero ?? "",
      heroAlt: b.heroAlt,
      intro: b.intro,
      name: b.name,
      origin: b.origin,
      position: i,
      pricing: b.pricing,
      slug: b.slug,
    })),
    defaults: { brands: defaultBrands(), home: DEFAULT_HOME },
    home,
    products: Object.fromEntries(home.selectionIds.map((pid) => [pid, lite(pid)])),
    storedBrands: storedBrands.length,
  };
});

const str = (max: number) => z.string().max(max);
export const adminSaveHomeFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      address: str(300),
      brandsEyebrow: str(80),
      brandsTitle: str(160),
      email: str(160),
      hours: str(200),
      journalIds: z.array(z.number().int().positive()).max(3),
      journalShow: z.boolean(),
      journalTitle: str(160),
      mapsUrl: str(600),
      phone: str(40),
      whatsapp: z.string().trim().max(30).regex(/^[\d\s+().-]*$/, "Numéro WhatsApp : chiffres uniquement."),
      prosCredit: str(160),
      prosEyebrow: str(160),
      prosImage: str(600),
      prosImageAlt: str(240),
      prosText: str(1200),
      prosTitle: str(200),
      scenes: z
        .array(z.object({ body: str(600), ctaHref: str(300), ctaLabel: str(80), kicker: str(120), label: str(40), tags: str(200), title: str(160) }))
        .length(4),
      selectionIds: z.array(z.number().int().positive()).max(24),
      selectionTitle: str(160),
      services: z.array(z.object({ text: str(400), title: str(120) })).min(1).max(8),
      servicesTitle: str(160),
      showroomEyebrow: str(80),
      showroomTitle: str(160),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    const home = mergeHome(data);
    await run(
      "INSERT INTO site_content (key, value) VALUES ('home', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
      JSON.stringify(home),
    );
    await bumpLive();
    return { ok: true };
  });

export const adminResetHomeFn = createServerFn({ method: "POST" }).handler(async () => {
  assertSameOrigin();
  await requireAdmin();
  await run("DELETE FROM site_content WHERE key = 'home'");
  await bumpLive();
  return { ok: true };
});

export const adminSaveBrandsFn = createServerFn({ method: "POST" })
  .validator(
    z.array(
      z.object({
        card: str(600),
        credit: str(160),
        hero: str(600),
        heroAlt: str(240),
        intro: str(1200),
        origin: str(80),
        position: z.number().int().min(0).max(50),
        pricing: str(80),
        slug: z.string().max(40),
      }),
    ).max(20),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    const known = new Set(defaultBrands().map((b) => b.slug));
    const clean = data.filter((b) => known.has(b.slug));
    await run(
      "INSERT INTO site_content (key, value) VALUES ('brands', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
      JSON.stringify(clean),
    );
    await bumpLive();
    return { ok: true };
  });
