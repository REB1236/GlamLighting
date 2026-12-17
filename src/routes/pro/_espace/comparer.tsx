import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { Empty, PageHead, PriceBlock } from "@/components/glam/pro-ui";
import { compareFn } from "@/lib/pro/pro.functions";
import { searchText } from "@/lib/search-param";

export const Route = createFileRoute("/pro/_espace/comparer")({
  validateSearch: z.object({ ids: searchText(60).optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ ids: (search.ids ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 4) }),
  loader: ({ deps }) => compareFn({ data: { ids: deps.ids } }),
  head: () => ({ meta: [{ title: "Comparer · Espace pro | GLAM lighting" }] }),
  component: Compare,
});

function Compare() {
  const list = Route.useLoaderData();
  const labels = [...new Set(list.flatMap((x) => x.product.specs.map(([k]) => k)))];
  return (
    <>
      <PageHead kicker="Catalogue" title="Comparaison de références">
        <Link className="pro-btn-ghost" to="/pro/catalogue">
          Retour au catalogue
        </Link>
      </PageHead>
      {list.length < 2 ? (
        <Empty title="Choisissez au moins deux références">Utilisez le bouton ⇄ sur les fiches du catalogue.</Empty>
      ) : (
        <div className="pro-compare">
          {list.map(({ card, product }) => (
            <div key={card.id}>
              <Link className={`pro-card-media glam-bg-${card.img.bg}`} params={{ slug: card.slug }} to="/pro/catalogue/$slug">
                <img alt={card.name} src={card.img.s} />
              </Link>
              <span className="pro-card-brand">{card.brand}</span>
              <Link className="pro-card-name" params={{ slug: card.slug }} to="/pro/catalogue/$slug">
                {card.name}
              </Link>
              <PriceBlock compact pro={card.pro} />
              <span className="pro-card-avail">{card.pro.availability}</span>
              <dl>
                <dt>Type</dt>
                <dd>{card.type}</dd>
                <dt>Référence</dt>
                <dd>{card.ref || "—"}</dd>
                {labels.map((k) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{product.specs.find(([x]) => x === k)?.[1] ?? "—"}</dd>
                  </div>
                ))}
              </dl>
              {product.fiche.pdf ? (
                <a className="pro-link" href={product.fiche.pdf} rel="noreferrer" target="_blank">
                  Fiche éditeur
                </a>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
