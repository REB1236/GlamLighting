import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { brands } from "@/glam-catalog";

import { CATEGORIES, categoryBySlug } from "./categories";
import { brandPage, brandsIndex, categoriesIndex, categoryPage, homeData, productPage, products, searchProducts } from "./catalog.server";
import { liveArticles } from "./journal/journal.server";
import { homeContent, seoContent } from "./site/live.server";

export const getHome = createServerFn({ method: "GET" }).handler(async () => {
  const content = homeContent();
  let articles: Awaited<ReturnType<typeof liveArticles>> = [];
  if (content.journalShow) {
    try {
      if (content.journalIds.length) {
        const list = await liveArticles(`a.id IN (${content.journalIds.map(() => "?").join(",")})`, content.journalIds, 12);
        articles = content.journalIds.map((id) => list.find((a) => a.id === id)).filter((a) => a != null);
      } else articles = await liveArticles("", [], 3);
    } catch {
      articles = [];
    }
  }
  const data = homeData(content.selectionIds);
  return {
    ...data,
    articles: articles.slice(0, 3),
    brands: brands.map((b) => ({ card: b.card, heroAlt: b.heroAlt, name: b.name, origin: b.origin, pricing: b.pricing, slug: b.slug })),
    content,
    seo: seoContent().home ?? null,
  };
});

export const getBrand = createServerFn({ method: "GET" })
  .validator(
    z.object({
      brand: z.string().min(1),
      max: z.number().min(0).max(1e8).optional(),
      min: z.number().min(0).max(1e8).optional(),
      page: z.number().int().min(1).optional(),
      q: z.string().max(80).optional(),
      sort: z.string().max(20).optional(),
      style: z.string().max(60).optional(),
      type: z.string().max(60).optional(),
      u: z.string().max(40).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const page = brandPage(data);
    return page ? { ...page, seo: seoContent().brands?.[data.brand] ?? null } : page;
  });

export const searchCatalogFn = createServerFn({ method: "GET" })
  .validator(z.object({ q: z.string().max(80) }))
  .handler(async ({ data }) => searchProducts(data.q));

/** What every public page needs for its header and footer: brands, categories with products, contact details. */
export const siteChromeFn = createServerFn({ method: "GET" }).handler(async () => {
  const c = homeContent();
  return {
    brands: brands.map((b) => ({ name: b.name, slug: b.slug })),
    categories: CATEGORIES.map((cat) => ({ count: products.filter((p) => cat.types.includes(p.type)).length, name: cat.name, slug: cat.slug })).filter((x) => x.count > 0),
    contact: { address: c.address, email: c.email, hours: c.hours, mapsUrl: c.mapsUrl, phone: c.phone, whatsapp: c.whatsapp },
  };
});

export const brandsIndexFn = createServerFn({ method: "GET" }).handler(async () => brandsIndex());

export const categoriesIndexFn = createServerFn({ method: "GET" }).handler(async () => categoriesIndex(CATEGORIES));

export const categoryPageFn = createServerFn({ method: "GET" })
  .validator(z.object({ brand: z.string().max(40).optional(), page: z.number().int().min(1).optional(), slug: z.string().max(60), sort: z.string().max(20).optional() }))
  .handler(async ({ data }) => {
    const cat = categoryBySlug(data.slug);
    return cat ? categoryPage(cat, data) : null;
  });

export const getProduct = createServerFn({ method: "GET" })
  .validator(z.object({ slug: z.string().min(1).max(200) }))
  .handler(async ({ data }) => productPage(data.slug));
