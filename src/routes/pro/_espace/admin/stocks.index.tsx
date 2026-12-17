import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { ExportButton, Filters, Kpi, mad, money, SortSelect } from "@/components/glam/admin-ui";
import { Empty, Notice, PageHead, Pager, useAction } from "@/components/glam/pro-ui";
import { exportFn } from "@/lib/admin/import.functions";
import { stockFromCatalogFn, stockListFn } from "@/lib/admin/stock.functions";
import { can } from "@/lib/pro/perms";
import { searchText } from "@/lib/search-param";
import { STOCK_SORTS } from "@/lib/admin/sort-options";

export const Route = createFileRoute("/pro/_espace/admin/stocks/")({
  validateSearch: z.object({
    brand: z.string().max(60).optional().catch(undefined),
    filter: z.enum(["all", "instock", "low", "out"]).optional().catch(undefined),
    page: z.coerce.number().int().min(1).optional().catch(undefined),
    q: searchText().optional().catch(undefined),
    sort: z.string().max(20).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => stockListFn({ data: { ...deps, brand: deps.brand || undefined, q: deps.q || undefined, sort: deps.sort || undefined } }),
  head: () => ({ meta: [{ title: "Inventaire · Stocks | GLAM lighting" }] }),
  component: Stock,
});

const FILTERS = { all: "Tout", instock: "En stock", low: "Stock bas", out: "Rupture" } as const;

function Stock() {
  const d = Route.useLoaderData();
  const s = Route.useSearch();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "stocks", "edit");
  const init = useAction();
  const qs = (p: number) => `/pro/admin/stocks?${new URLSearchParams({ ...(s.q ? { q: s.q } : {}), ...(s.brand ? { brand: s.brand } : {}), ...(s.filter ? { filter: s.filter } : {}), ...(s.sort ? { sort: s.sort } : {}), page: String(p) })}`;
  return (
    <>
      <PageHead kicker="Stocks & achats" lead="Les quantités bougent toutes seules à chaque vente et à chaque réception d'achat. Ici, vous corrigez, comptez et fixez les seuils d'alerte." title="Inventaire">
        <ExportButton filename="glam-stock.xlsx" load={() => exportFn({ data: { type: "stock" } })} />
        {edit ? (
          <Link className="pro-btn" params={{ id: "nouveau" }} to="/pro/admin/stocks/$id">
            Ajouter un article
          </Link>
        ) : null}
      </PageHead>

      {d.empty ? (
        <section className="pro-panel ax-start">
          <h2 className="pro-h2">Créer l'inventaire</h2>
          <p>Deux façons de démarrer, combinables :</p>
          {init.error ? <Notice tone="error">{init.error}</Notice> : null}
          <div className="ax-two">
            <div>
              <h3 className="pro-h3">Reprendre les quantités du catalogue</h3>
              <p className="pro-muted">
                {d.catalogWithStock} produit(s) du site avaient des pièces en magasin lors de l'import du catalogue. Une ligne de stock est créée pour chacun, avec cette quantité. Vous pourrez ensuite la corriger.
              </p>
              {edit && d.catalogWithStock ? (
                <button className="pro-btn" disabled={init.busy} onClick={() => init.act(() => stockFromCatalogFn())} type="button">
                  {init.busy ? "Création…" : `Créer ${d.catalogWithStock} ligne(s)`}
                </button>
              ) : null}
            </div>
            <div>
              <h3 className="pro-h3">Importer votre fichier Excel</h3>
              <p className="pro-muted">Référence, désignation, quantité, prix d'achat… Les références du catalogue sont reconnues automatiquement.</p>
              {edit ? (
                <Link className="pro-btn-line" search={{ type: "stock" }} to="/pro/admin/import">
                  Importer un fichier
                </Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <div className="ax-kpis">
        <Kpi label="Articles suivis" note={`${d.summary.pieces} pièce(s) en stock`} value={d.summary.items} />
        {d.costs ? <Kpi label="Valeur du stock" note={d.summary.missingCost ? `${d.summary.missingCost} article(s) sans prix d'achat` : "au prix d'achat"} value={mad(d.summary.value)} /> : null}
        <Kpi label="Stock bas" to="/pro/admin/stocks?filter=low" tone={d.summary.low ? "alert" : undefined} value={d.summary.low} />
        <Kpi label="En rupture" to="/pro/admin/stocks?filter=out" value={d.summary.out} />
      </div>

      <div className="pro-chips" style={{ marginBottom: "1rem" }}>
        {Object.entries(FILTERS).map(([k, v]) => (
          <a aria-pressed={(s.filter ?? "all") === k} href={`/pro/admin/stocks?filter=${k}${s.brand ? `&brand=${encodeURIComponent(s.brand)}` : ""}`} key={k}>
            {v}
          </a>
        ))}
      </div>
      <Filters action="/pro/admin/stocks">
        <input aria-label="Rechercher" defaultValue={s.q} name="q" placeholder="Désignation, référence, emplacement…" type="search" />
        <select aria-label="Marque" defaultValue={s.brand ?? ""} name="brand">
          <option value="">Toutes les marques</option>
          {d.brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        <SortSelect options={STOCK_SORTS} value={s.sort} />
        {s.filter ? <input name="filter" type="hidden" value={s.filter} /> : null}
      </Filters>

      {d.rows.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table" data-nosort="">
            <thead>
              <tr>
                <th aria-label="Photo" />
                <th>Article</th>
                <th>Emplacement</th>
                <th className="num">Quantité</th>
                <th className="num">Seuil</th>
                {d.costs ? <th className="num">Prix d'achat</th> : null}
                <th className="num">Prix de vente</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((r) => {
                const low = r.min_qty != null && r.qty <= r.min_qty;
                return (
                  <tr key={r.id}>
                    <td>{r.img ? <img alt="" className="pro-thumb" height="44" loading="lazy" src={r.img} width="44" /> : null}</td>
                    <td>
                      <Link params={{ id: String(r.id) }} to="/pro/admin/stocks/$id">
                        {r.label}
                      </Link>
                      <div className="pro-muted pro-small">{[r.brand, r.ref].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td>{r.location ?? ""}</td>
                    <td className={`num ax-qty${r.qty <= 0 ? " ax-red" : low ? " ax-brass" : ""}`}>{r.qty}</td>
                    <td className="num">{r.min_qty ?? ""}</td>
                    {d.costs ? <td className="num">{r.unit_cost != null ? money(r.unit_cost) : <span className="pro-muted">à compléter</span>}</td> : null}
                    <td className="num">{r.sale_price != null ? money(r.sale_price) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : !d.empty ? (
        <Empty title="Aucun article ne correspond" />
      ) : null}
      <Pager page={d.page} pages={d.pages} to={qs} />
    </>
  );
}
