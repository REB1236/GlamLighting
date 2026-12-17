import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { ExportButton, Filters, Kpi, mad, Options, SortSelect } from "@/components/glam/admin-ui";
import { Badge, Empty, fmtDate, PageHead, Pager } from "@/components/glam/pro-ui";
import { exportFn } from "@/lib/admin/import.functions";
import { DELIVERY, PAYMENTS, SALE_STATUS } from "@/lib/admin/options";
import { salesFn } from "@/lib/admin/sales.functions";
import { SALE_SORTS } from "@/lib/admin/sort-options";
import { can } from "@/lib/pro/perms";
import { searchText } from "@/lib/search-param";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const Route = createFileRoute("/pro/_espace/admin/ventes/")({
  validateSearch: z.object({
    from: day.optional().catch(undefined),
    page: z.coerce.number().int().min(1).optional().catch(undefined),
    q: searchText().optional().catch(undefined),
    sort: z.string().max(20).optional().catch(undefined),
    status: z.string().max(20).optional().catch(undefined),
    to: day.optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => salesFn({ data: { ...deps, q: deps.q || undefined, sort: deps.sort || undefined, status: deps.status || undefined } }),
  head: () => ({ meta: [{ title: "Ventes · Commandes | GLAM lighting" }] }),
  component: Sales,
});

const STATUS_TONE: Record<string, string> = { a_payer: "nouvelle", acompte: "devis_envoye", annulee: "annulee", payee: "active", transfert: "envoyee" };

function Sales() {
  const d = Route.useLoaderData();
  const s = Route.useSearch();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "commandes", "edit");
  const qs = (p: number) => `/pro/admin/ventes?${new URLSearchParams({ ...(s.q ? { q: s.q } : {}), ...(s.status ? { status: s.status } : {}), ...(s.from ? { from: s.from } : {}), ...(s.to ? { to: s.to } : {}), ...(s.sort ? { sort: s.sort } : {}), page: String(p) })}`;
  return (
    <>
      <PageHead kicker="Commandes" lead="Chaque vente du showroom, avec son client, son paiement et sa livraison. Le stock se met à jour à l'enregistrement." title="Ventes showroom">
        <ExportButton filename="glam-ventes.xlsx" load={() => exportFn({ data: { type: "ventes" } })} />
        {edit ? (
          <>
            <Link className="pro-btn-line" search={{ type: "ventes" }} to="/pro/admin/import">
              Importer
            </Link>
            <Link className="pro-btn" params={{ id: "nouveau" }} to="/pro/admin/ventes/$id">
              Nouvelle vente
            </Link>
          </>
        ) : null}
      </PageHead>
      <div className="ax-kpis">
        <Kpi label="Ventes" note="sur la sélection" value={d.totals.count} />
        <Kpi label="Montant TTC" value={mad(d.totals.ttc)} />
        <Kpi label="Reste à encaisser" tone={d.totals.due ? "alert" : undefined} value={mad(d.totals.due)} />
      </div>
      <Filters action="/pro/admin/ventes">
        <input aria-label="Rechercher" defaultValue={s.q} name="q" placeholder="N° de vente ou client" type="search" />
        <label className="ax-inline">
          Du <input defaultValue={s.from} name="from" type="date" />
        </label>
        <label className="ax-inline">
          au <input defaultValue={s.to} name="to" type="date" />
        </label>
        <select aria-label="Statut" defaultValue={s.status ?? ""} name="status">
          <Options empty="Tous les statuts" options={SALE_STATUS} />
        </select>
        <SortSelect options={SALE_SORTS} value={s.sort} />
      </Filters>
      {d.rows.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table" data-nosort="">
            <thead>
              <tr>
                <th>N°</th>
                <th>Date</th>
                <th>Client</th>
                <th className="num">Pièces</th>
                <th>Paiement</th>
                <th>Livraison</th>
                <th className="num">Total TTC</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link params={{ id: String(r.id) }} to="/pro/admin/ventes/$id">
                      {r.number}
                    </Link>
                    {r.seller ? <div className="pro-muted pro-small">{r.seller}</div> : null}
                  </td>
                  <td>{fmtDate(r.sold_at)}</td>
                  <td>{r.contact ?? r.customer_name ?? <span className="pro-muted">Client de passage</span>}</td>
                  <td className="num">{r.lines ?? 0}</td>
                  <td>{r.payment ? (PAYMENTS[r.payment as keyof typeof PAYMENTS] ?? r.payment) : ""}</td>
                  <td>{DELIVERY[r.delivery as keyof typeof DELIVERY] ?? r.delivery}</td>
                  <td className="num">{mad(r.total_ttc)}</td>
                  <td>
                    <Badge label={SALE_STATUS[r.status as keyof typeof SALE_STATUS] ?? r.status} status={STATUS_TONE[r.status] ?? "envoyee"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucune vente">{edit ? "Enregistrez votre première vente : le stock et les chiffres se mettront à jour tout seuls." : null}</Empty>
      )}
      <Pager page={d.page} pages={d.pages} to={qs} />
    </>
  );
}
