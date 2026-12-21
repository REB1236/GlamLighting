import { createFileRoute } from "@tanstack/react-router";

import { brands } from "@/glam-catalog";
import { CATEGORIES } from "@/lib/categories";
import { SITE } from "@/lib/seo";
import { duplicateOf, products } from "@/lib/catalog.server";
import { sitemapEntries } from "@/lib/journal/journal.server";

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const origin = SITE;
        const urls: { loc: string; lastmod?: string; freq: string; pr: string }[] = [
          { freq: "weekly", loc: "/", pr: "1.0" },
          { freq: "weekly", loc: "/journal", pr: "0.9" },
          { freq: "monthly", loc: "/marques", pr: "0.8" },
          { freq: "monthly", loc: "/categories", pr: "0.8" },
          ...brands.map((b) => ({ freq: "weekly", loc: `/marques/${b.slug}`, pr: "0.8" })),
          ...CATEGORIES.filter((c) => products.some((p) => c.types.includes(p.type))).map((c) => ({ freq: "weekly", loc: `/categories/${c.slug}`, pr: "0.7" })),
          { freq: "monthly", loc: "/professionnels", pr: "0.8" },
          { freq: "monthly", loc: "/contact", pr: "0.7" },
          { freq: "yearly", loc: "/mentions-legales", pr: "0.2" },
          { freq: "yearly", loc: "/confidentialite", pr: "0.2" },
        ];
        try {
          const j = await sitemapEntries();
          for (const c of j.categories) urls.push({ freq: "weekly", loc: `/journal/rubrique/${c.slug}`, pr: "0.6" });
          for (const d of j.dossiers) urls.push({ freq: "monthly", loc: `/journal/dossier/${d.slug}`, pr: "0.6" });
          for (const a of j.articles) urls.push({ freq: "monthly", lastmod: a.updated_at.slice(0, 10), loc: `/journal/${a.slug}`, pr: "0.8" });
        } catch {
          /* journal unavailable: keep the catalogue */
        }
        for (const p of products) if (!duplicateOf(p)) urls.push({ freq: "monthly", loc: `/produit/${p.slug}`, pr: "0.5" });
        const xml = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...urls.map(
            (u) =>
              `  <url><loc>${esc(origin + u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}<changefreq>${u.freq}</changefreq><priority>${u.pr}</priority></url>`,
          ),
          "</urlset>",
        ].join("\n");
        return new Response(xml, {
          headers: {
            "Cache-Control": "public, max-age=3600",
            "Content-Type": "application/xml; charset=utf-8",
          },
        });
      },
    },
  },
});
