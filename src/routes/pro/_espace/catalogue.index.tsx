import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { ProCard, useCompare } from "@/components/glam/pro-catalogue";
import { Empty, PageHead, Pager } from "@/components/glam/pro-ui";
import { proCatalogueFn, projectChoicesFn } from "@/lib/pro/pro.functions";
import { searchText } from "@/lib/search-param";

const search = z.object({
  dispo: z.boolean().optional().catch(undefined),
  espace: z.coerce.number().int().optional().catch(undefined),
  marque: z.string().max(40).optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().catch(undefined),
  projet: z.coerce.number().int().optional().catch(undefined),
  q: searchText().optional().catch(undefined),
  type: z.string().max(60).optional().catch(undefined),
});

export const Route = createFileRoute("/pro/_espace/catalogue/")({
  validateSearch: search,
  loaderDeps: ({ search: s }) => ({ dispo: s.dispo, marque: s.marque, page: s.page, q: s.q, type: s.type }),
  loader: async ({ deps }) => {
    const [cat, projects] = await Promise.all([
      proCatalogueFn({ data: { brand: deps.marque, dispo: deps.dispo, page: deps.page, q: deps.q, type: deps.type } }),
      projectChoicesFn(),
    ]);
    return { cat, projects };
  },
  head: () => ({ meta: [{ title: "Catalogue pro · Espace pro | GLAM lighting" }] }),
  component: Catalogue,
});

function Catalogue() {
  const { cat, projects } = Route.useLoaderData();
  const s = Route.useSearch();
  const compare = useCompare();
  const preset = { espace: s.espace, projet: s.projet };
  const target = s.projet ? projects.find((p) => p.id === s.projet) : null;
  const url = (o: Record<string, string | number | boolean | undefined>) => {
    const sp = new URLSearchParams();
    const all = { dispo: s.dispo, espace: s.espace, marque: s.marque, projet: s.projet, q: s.q, type: s.type, ...o };
    for (const [k, v] of Object.entries(all)) if (v !== undefined && v !== "" && v !== false) sp.set(k, String(v));
    const qs = sp.toString();
    return `/pro/catalogue${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHead kicker="Catalogue professionnel" lead="Vos prix, la disponibilité et les fiches techniques de toutes les marques GLAM." title="Catalogue">
        <Link className="pro-btn-ghost" to="/pro/favoris">
          Mes favoris
        </Link>
      </PageHead>
      {target ? (
        <p className="pro-notice">
          Vous ajoutez des luminaires au projet <strong style={{ fontWeight: 500 }}>{target.name}</strong>.{" "}
          <Link className="pro-link" params={{ id: String(target.id) }} to="/pro/projets/$id">
            Retour au projet
          </Link>
        </p>
      ) : null}

      <form action="/pro/catalogue" className="pro-toolbar" method="get">
        {s.marque ? <input name="marque" type="hidden" value={s.marque} /> : null}
        {s.projet ? <input name="projet" type="hidden" value={s.projet} /> : null}
        {s.espace ? <input name="espace" type="hidden" value={s.espace} /> : null}
        <input aria-label="Rechercher" defaultValue={s.q} name="q" placeholder="Nom, référence, finition, collection…" type="search" />
        <select aria-label="Type" defaultValue={s.type ?? ""} name="type">
          <option value="">Tous les types</option>
          {cat.types.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name} ({t.count})
            </option>
          ))}
        </select>
        <label className="pro-check" style={{ alignItems: "center" }}>
          <input defaultChecked={s.dispo} name="dispo" type="checkbox" value="true" />
          <span>En stock</span>
        </label>
        <button className="pro-btn" type="submit">
          Filtrer
        </button>
      </form>

      <nav aria-label="Marques" className="pro-chips" style={{ marginBottom: "1.5rem" }}>
        <a aria-current={!s.marque ? "page" : undefined} href={url({ marque: undefined, page: undefined, type: undefined })}>
          Toutes les marques
        </a>
        {cat.brands.map((b) => (
          <a aria-current={s.marque === b.slug ? "page" : undefined} href={url({ marque: b.slug, page: undefined, type: undefined })} key={b.slug}>
            {b.name} <span>{b.count}</span>
          </a>
        ))}
      </nav>

      <p className="pro-muted pro-small">{cat.count} référence{cat.count > 1 ? "s" : ""}</p>
      {cat.items.length ? (
        <div className="pro-cards">
          {cat.items.map((c) => (
            <ProCard c={c} compare={compare} key={c.id} preset={preset} projects={projects} />
          ))}
        </div>
      ) : (
        <Empty title="Aucune référence">Essayez un autre mot ou retirez un filtre.</Empty>
      )}
      <Pager page={cat.page} pages={cat.pages} to={(p) => url({ page: p })} />

      {compare.ids.length ? (
        <div className="pro-compare-bar">
          <span>
            {compare.ids.length} référence{compare.ids.length > 1 ? "s" : ""} à comparer (4 maximum)
          </span>
          <span className="pro-head-actions">
            <button className="pro-link" onClick={compare.clear} style={{ color: "inherit" }} type="button">
              Vider
            </button>
            <a className="pro-btn" href={`/pro/comparer?ids=${compare.ids.join(",")}`}>
              Comparer
            </a>
          </span>
        </div>
      ) : null}
    </>
  );
}
