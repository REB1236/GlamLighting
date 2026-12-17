import { createFileRoute, Link } from "@tanstack/react-router";

import { ProCard, useCompare } from "@/components/glam/pro-catalogue";
import { Empty, PageHead } from "@/components/glam/pro-ui";
import { favoritesFn, projectChoicesFn } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/favoris")({
  loader: async () => {
    const [items, projects] = await Promise.all([favoritesFn(), projectChoicesFn()]);
    return { items, projects };
  },
  head: () => ({ meta: [{ title: "Favoris · Espace pro | GLAM lighting" }] }),
  component: Favorites,
});

function Favorites() {
  const { items, projects } = Route.useLoaderData();
  const compare = useCompare();
  return (
    <>
      <PageHead kicker="Sélection" lead="Les pièces que vous avez mises de côté, avec vos prix à jour." title="Favoris" />
      {items.length ? (
        <div className="pro-cards">
          {items.map((c) => (
            <ProCard c={{ ...c, favorite: true }} compare={compare} key={c.id} projects={projects} />
          ))}
        </div>
      ) : (
        <Empty
          action={
            <Link className="pro-btn" to="/pro/catalogue">
              Parcourir le catalogue
            </Link>
          }
          title="Aucun favori"
        >
          Touchez ♥ sur une référence pour la retrouver ici.
        </Empty>
      )}
      {compare.ids.length > 1 ? (
        <div className="pro-compare-bar">
          <span>{compare.ids.length} références à comparer</span>
          <a className="pro-btn" href={`/pro/comparer?ids=${compare.ids.join(",")}`}>
            Comparer
          </a>
        </div>
      ) : null}
    </>
  );
}
