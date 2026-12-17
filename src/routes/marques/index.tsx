import { createFileRoute } from "@tanstack/react-router";

import { GlamFooter, GlamHeader } from "@/components/glam/chrome";
import { brandsIndexFn } from "@/lib/catalog.functions";
import { abs, breadcrumbLd, seo, webPageLd } from "@/lib/seo";

const TITLE = "Les marques du showroom : Masiero, Slamp, Eglo… | GLAM lighting";
const DESC =
  "Les cinq maisons présentées au showroom GLAM lighting à Rabat : Masiero, Il Pezzo Mancante, Slamp, Iris Cristal et Eglo. Luminaires d'édition et marques européennes.";

export const Route = createFileRoute("/marques/")({
  loader: () => brandsIndexFn(),
  head: ({ loaderData }) =>
    seo({
      description: DESC,
      jsonLd: [
        breadcrumbLd([
          ["Accueil", "/"],
          ["Marques", "/marques"],
        ]),
        {
          ...webPageLd({ description: DESC, name: "Les marques du showroom", path: "/marques", type: "CollectionPage" }),
          hasPart: (loaderData ?? []).map((b) => ({ "@type": "Brand", name: b.name, url: abs(`/marques/${b.slug}`) })),
        },
      ],
      path: "/marques",
      title: TITLE,
    }),
  component: BrandsPage,
});

function BrandsPage() {
  const list = Route.useLoaderData();
  return (
    <div className="glam">
      <GlamHeader solid />
      <main className="glam-page" id="contenu">
        <nav aria-label="Fil d'Ariane" className="glam-crumbs glam-crumbs-ink">
          <a href="/">Accueil</a> / Marques
        </nav>
        <header className="glam-page-head">
          <p className="glam-eyebrow">Nos éditeurs</p>
          <h1 className="glam-h2">Les marques au showroom</h1>
          <p className="glam-page-lead">
            Luminaires d'édition italiens, cristal espagnol et catalogue européen : chaque maison est présentée allumée au showroom d'Agdal.
          </p>
        </header>
        <ul className="glam-brand-list">
          {list.map((b) => (
            <li key={b.slug}>
              <a className="glam-brand-row" href={`/marques/${b.slug}`}>
                <span className="glam-brand-row-media">
                  <img alt={b.heroAlt || `Luminaire ${b.name}`} height={400} loading="lazy" src={b.card} width={320} />
                </span>
                <span className="glam-brand-row-copy">
                  <span className="glam-brand-name">{b.name}</span>
                  <span className="glam-brand-meta">
                    {b.origin} · {b.pricing} · {b.count} pièces
                  </span>
                  <span className="glam-brand-row-intro">{b.intro}</span>
                  <span className="glam-cta-catalogue">
                    Voir la collection <span aria-hidden="true">→</span>
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="glam-page-cross">
          Vous cherchez un type de luminaire plutôt qu'une marque ? <a href="/categories">Parcourir par catégorie</a>
        </p>
      </main>
      <GlamFooter />
    </div>
  );
}
