import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { Empty, fmtSize, PageHead, Pager } from "@/components/glam/pro-ui";
import { DOC_KINDS, libraryFn } from "@/lib/pro/pro.functions";
import { searchText } from "@/lib/search-param";

export const Route = createFileRoute("/pro/_espace/bibliotheque")({
  validateSearch: z.object({
    marque: z.string().max(60).optional().catch(undefined),
    page: z.coerce.number().int().min(1).optional().catch(undefined),
    q: searchText().optional().catch(undefined),
    type: z.string().max(20).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => libraryFn({ data: { brand: deps.marque, kind: deps.type, page: deps.page, q: deps.q } }),
  head: () => ({ meta: [{ title: "Bibliothèque technique · Espace pro | GLAM lighting" }] }),
  component: Library,
});

function Library() {
  const d = Route.useLoaderData();
  const s = Route.useSearch();
  const url = (o: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ marque: s.marque, q: s.q, type: s.type, ...o })) if (v) sp.set(k, String(v));
    const qs = sp.toString();
    return `/pro/bibliotheque${qs ? `?${qs}` : ""}`;
  };
  return (
    <>
      <PageHead
        kicker="Ressources"
        lead="Fiches techniques, plans, modèles BIM, photométries, notices, certifications et catalogues des fabricants, au fur et à mesure de leur mise à disposition."
        title="Bibliothèque technique"
      />
      <form action="/pro/bibliotheque" className="pro-toolbar" method="get">
        {s.type ? <input name="type" type="hidden" value={s.type} /> : null}
        <input aria-label="Rechercher" defaultValue={s.q} name="q" placeholder="Produit, référence, collection…" type="search" />
        <select aria-label="Marque" defaultValue={s.marque ?? ""} name="marque">
          <option value="">Toutes les marques</option>
          {d.brands.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <button className="pro-btn" type="submit">
          Rechercher
        </button>
      </form>
      <nav aria-label="Types de documents" className="pro-chips" style={{ marginBottom: "1.5rem" }}>
        <a aria-current={!s.type ? "page" : undefined} href={url({ page: undefined, type: undefined })}>
          Tous
        </a>
        {d.kinds.map((k) => (
          <a aria-current={s.type === k.key ? "page" : undefined} href={url({ page: undefined, type: k.key })} key={k.key}>
            {k.label} <span>{k.count}</span>
          </a>
        ))}
      </nav>
      {d.items.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Document</th>
                <th>Type</th>
                <th>Marque</th>
                <th className="num">Fichier</th>
              </tr>
            </thead>
            <tbody>
              {d.items.map((doc) => (
                <tr key={doc.key}>
                  <td>
                    <a href={doc.href} rel="noreferrer" target="_blank">
                      {doc.title}
                    </a>
                    {doc.product ? (
                      <div className="pro-list-meta">
                        <a href={`/pro/catalogue/${doc.product.slug}`}>Voir le produit</a>
                      </div>
                    ) : null}
                  </td>
                  <td>{DOC_KINDS[doc.kind] ?? doc.kind}</td>
                  <td>{doc.brand}</td>
                  <td className="num">
                    <a className="pro-btn-line" href={doc.href} rel="noreferrer" target="_blank">
                      {doc.external ? "Ouvrir" : `Télécharger${doc.size ? ` · ${fmtSize(doc.size)}` : ""}`}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucun document pour ce filtre">
          Les plans DWG, modèles BIM et fichiers IES sont ajoutés par l'équipe GLAM quand les fabricants les fournissent. Demandez-les à votre conseiller depuis la
          fiche produit.
        </Empty>
      )}
      <Pager page={d.page} pages={d.pages} to={(p) => url({ page: p })} />
    </>
  );
}
