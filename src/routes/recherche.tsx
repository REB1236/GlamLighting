import { seo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { GlamFooter, GlamHeader, ProductCard } from "@/components/glam/chrome";
import { searchCatalogFn } from "@/lib/catalog.functions";
import { searchText } from "@/lib/search-param";

export const Route = createFileRoute("/recherche")({
  validateSearch: z.object({ q: searchText().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ q: search.q ?? "" }),
  loader: ({ deps }) => (deps.q.trim() ? searchCatalogFn({ data: { q: deps.q } }) : { count: 0, items: [] }),
  head: () =>
    seo({
      description: "Recherchez un luminaire par nom, référence ou marque dans le catalogue du showroom GLAM lighting à Rabat.",
      noindex: true,
      path: "/recherche",
      title: "Recherche | GLAM lighting",
    }),
  component: SearchPage,
});

function SearchPage() {
  const r = Route.useLoaderData();
  const { q } = Route.useSearch();
  return (
    <div className="glam">
      <GlamHeader solid />
      <main className="glam-search-page" id="contenu">
        <h1 className="glam-h2">Rechercher une pièce</h1>
        <form action="/recherche" className="glam-search" method="get" role="search">
          <label htmlFor="glam-sq">Nom, référence ou marque</label>
          <input autoComplete="off" autoFocus={!q} defaultValue={q} enterKeyHint="search" id="glam-sq" name="q" placeholder="Ex. Nappe, 94497, Slamp…" type="search" />
          <button type="submit">Chercher</button>
        </form>
        {q ? (
          <p className="glam-count" role="status">
            {r.count} {r.count > 1 ? "pièces" : "pièce"} pour « {q} »{r.count > r.items.length ? ` · ${r.items.length} premières affichées` : ""}
          </p>
        ) : null}
        {r.items.length ? (
          <div className="glam-grid">
            {r.items.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        ) : q ? (
          <p className="glam-empty">
            Aucune pièce ne correspond. Vérifiez la référence, ou <a href="/contact#devis">écrivez-nous</a> : nous trouvons aussi les pièces hors catalogue.
          </p>
        ) : null}
      </main>
      <GlamFooter />
    </div>
  );
}
