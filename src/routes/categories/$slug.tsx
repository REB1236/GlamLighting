import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";

import { GlamFooter, GlamHeader, ProductCard } from "@/components/glam/chrome";
import { categoryPageFn } from "@/lib/catalog.functions";
import { breadcrumbLd, seo, webPageLd } from "@/lib/seo";

export const Route = createFileRoute("/categories/$slug")({
  validateSearch: z.object({
    marque: z.string().max(40).optional().catch(undefined),
    page: z.coerce.number().int().min(1).optional().catch(undefined),
    sort: z.string().max(20).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    const d = await categoryPageFn({ data: { brand: deps.marque, page: deps.page, slug: params.slug, sort: deps.sort } });
    if (!d) throw notFound();
    return d;
  },
  head: ({ loaderData: d, match }) => {
    if (!d) return {};
    const sp = match.search;
    // Sorted variants are not indexed. Pages 2, 3… are indexed with their own address, so Google reaches every product.
    const variant = Boolean(sp.sort);
    const brandName = d.brands.find((b) => b.slug === d.brand)?.name;
    const qs = new URLSearchParams();
    if (d.brand) qs.set("marque", d.brand);
    if (d.page > 1) qs.set("page", String(d.page));
    const path = `/categories/${d.category.slug}${qs.size ? `?${qs}` : ""}`;
    const pageSuffix = d.page > 1 ? ` (page ${d.page})` : "";
    const baseTitle = brandName ? `${d.category.name} ${brandName} à Rabat` : `${d.category.name} à Rabat : ${d.total} modèles`;
    const title = `${baseTitle}${pageSuffix} | GLAM lighting`;
    const description = `${d.page > 1 ? `Page ${d.page} sur ${d.pages}. ` : ""}${d.category.lead} ${d.total} pièces au showroom GLAM lighting, Agdal, Rabat.`;
    return seo({
      description,
      image: d.items[0]?.img.src ?? null,
      jsonLd: [
        breadcrumbLd([
          ["Accueil", "/"],
          ["Catégories", "/categories"],
          [d.category.name, `/categories/${d.category.slug}`],
        ]),
        webPageLd({ description, name: d.category.name, path, type: "CollectionPage" }),
      ],
      noindex: variant,
      path,
      title: title.length > 70 ? `${d.category.name}${pageSuffix} | GLAM lighting` : title,
    });
  },
  component: CategoryPage,
});

function href(slug: string, o: { marque?: string; sort?: string; page?: number }) {
  const sp = new URLSearchParams();
  if (o.marque) sp.set("marque", o.marque);
  if (o.sort) sp.set("sort", o.sort);
  if (o.page && o.page > 1) sp.set("page", String(o.page));
  const qs = sp.toString();
  return `/categories/${slug}${qs ? `?${qs}` : ""}#liste`;
}

function CategoryPage() {
  const d = Route.useLoaderData();
  const slug = d.category.slug;
  const priced = d.brand === "eglo" || (!d.brand && d.brands.some((b) => b.slug === "eglo"));
  return (
    <div className="glam">
      <GlamHeader solid />
      <main className="glam-page" id="contenu">
        <nav aria-label="Fil d'Ariane" className="glam-crumbs glam-crumbs-ink">
          <a href="/">Accueil</a> / <a href="/categories">Catégories</a> / {d.category.name}
        </nav>
        <header className="glam-page-head">
          <p className="glam-eyebrow">Toutes marques · {d.total} pièces</p>
          <h1 className="glam-h2">{d.category.name}</h1>
          <p className="glam-page-lead">{d.category.lead}</p>
        </header>

        <div className="glam-filter" id="liste">
          <span className="glam-filter-label" id="f-marque">
            Marque
          </span>
          <nav aria-labelledby="f-marque" className="glam-chips glam-chips-flat">
            <a aria-current={d.brand ? undefined : "page"} href={href(slug, { sort: d.sort })}>
              Toutes <span>{d.total}</span>
            </a>
            {d.brands.map((b) => (
              <a aria-current={b.slug === d.brand ? "page" : undefined} href={href(slug, { marque: b.slug, sort: d.sort })} key={b.slug}>
                {b.name} <span>{b.count}</span>
              </a>
            ))}
          </nav>
        </div>

        <div className="glam-count-row">
          <p className="glam-count" role="status">
            {d.count} {d.count > 1 ? "pièces" : "pièce"}
          </p>
          {priced ? (
            <nav aria-label="Trier" className="glam-sort">
              <span>Trier :</span>
              {[
                ["", "Par marque"],
                ["prix", "Prix croissant"],
                ["prix-desc", "Prix décroissant"],
              ].map(([k, label]) => (
                <a aria-current={d.sort === k ? "page" : undefined} href={href(slug, { marque: d.brand, sort: k || undefined })} key={k}>
                  {label}
                </a>
              ))}
            </nav>
          ) : null}
        </div>
        {d.sort ? <p className="glam-note">Les pièces sur demande (sans prix affiché) sont placées à la fin.</p> : null}

        <div className="glam-grid">
          {d.items.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>

        {d.pages > 1 ? (
          <nav aria-label="Pages" className="glam-pages">
            {d.page > 1 ? (
              <a href={href(slug, { marque: d.brand, page: d.page - 1, sort: d.sort })} rel="prev">
                <span aria-hidden="true">←</span> Précédent
              </a>
            ) : (
              <span />
            )}
            <span>
              Page {d.page} sur {d.pages}
            </span>
            {d.page < d.pages ? (
              <a href={href(slug, { marque: d.brand, page: d.page + 1, sort: d.sort })} rel="next">
                Suivant <span aria-hidden="true">→</span>
              </a>
            ) : (
              <span />
            )}
          </nav>
        ) : null}

        <p className="glam-page-cross">
          Autres catégories : <a href="/categories">tous les types de luminaires</a> · Par maison : <a href="/marques">les cinq marques</a>
        </p>
      </main>
      <GlamFooter />
    </div>
  );
}
