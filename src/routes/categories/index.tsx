import { createFileRoute } from "@tanstack/react-router";

import { GlamFooter, GlamHeader } from "@/components/glam/chrome";
import { categoriesIndexFn } from "@/lib/catalog.functions";
import { breadcrumbLd, seo, webPageLd } from "@/lib/seo";

const DESC =
  "Suspensions, plafonniers, appliques, lampadaires, lampes de table, éclairage architectural et extérieur : toutes les marques du showroom GLAM lighting, par type de luminaire.";

export const Route = createFileRoute("/categories/")({
  loader: () => categoriesIndexFn(),
  head: () =>
    seo({
      description: DESC,
      jsonLd: [
        breadcrumbLd([
          ["Accueil", "/"],
          ["Catégories", "/categories"],
        ]),
        webPageLd({ description: DESC, name: "Luminaires par catégorie", path: "/categories", type: "CollectionPage" }),
      ],
      path: "/categories",
      title: "Luminaires par catégorie | GLAM lighting Rabat",
    }),
  component: CategoriesPage,
});

function CategoriesPage() {
  const cats = Route.useLoaderData();
  return (
    <div className="glam">
      <GlamHeader solid />
      <main className="glam-page" id="contenu">
        <nav aria-label="Fil d'Ariane" className="glam-crumbs glam-crumbs-ink">
          <a href="/">Accueil</a> / Catégories
        </nav>
        <header className="glam-page-head">
          <p className="glam-eyebrow">Toutes marques</p>
          <h1 className="glam-h2">Luminaires par catégorie</h1>
          <p className="glam-page-lead">Choisissez un type de luminaire : chaque page réunit les pièces des marques du showroom, des maisons d'édition au catalogue Eglo.</p>
        </header>
        <ul className="glam-cat-grid">
          {cats.map((c) => (
            <li key={c.slug}>
              <a className="glam-cat-card" href={`/categories/${c.slug}`}>
                <span className={`glam-card-media glam-bg-${c.img?.bg ?? "pack"}`}>
                  {c.img ? <img alt="" height={600} loading="lazy" src={c.img.s} width={480} /> : null}
                </span>
                <span className="glam-cat-name">{c.name}</span>
                <span className="glam-brand-meta">
                  {c.count} pièces · {c.brands.join(", ")}
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="glam-page-cross">
          Ou par maison : <a href="/marques">voir les cinq marques</a>
        </p>
      </main>
      <GlamFooter />
    </div>
  );
}
