import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { Badge, Empty, fmtDate, fmtMoney, PageHead } from "@/components/glam/pro-ui";
import { adminCompaniesFn } from "@/lib/pro/admin.functions";
import { searchText } from "@/lib/search-param";

export const Route = createFileRoute("/pro/_espace/admin/comptes/")({
  validateSearch: z.object({ q: searchText().optional().catch(undefined), vue: z.string().max(20).optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => adminCompaniesFn({ data: { q: deps.q, status: deps.vue } }),
  head: () => ({ meta: [{ title: "Comptes et clients · Administration | GLAM lighting" }] }),
  component: Accounts,
});

const TIERS: Record<string, string> = { partner: "Partner", premium: "Premium", signature: "Signature" };

function Accounts() {
  const list = Route.useLoaderData();
  const s = Route.useSearch();
  const tab = (v?: string, label = "") => (
    <a aria-current={(s.vue ?? "") === (v ?? "") ? "page" : undefined} href={`/pro/admin/comptes${v ? `?vue=${v}` : ""}`}>
      {label}
    </a>
  );
  return (
    <>
      <PageHead kicker="Administration" lead="Validez les demandes, attribuez un niveau et un conseiller, suivez prospects et clients." title="Comptes et clients" />
      <nav className="pro-tabs">
        {tab(undefined, "Tous")}
        {tab("pending", "À valider")}
        {tab("prospects", "Prospects")}
        {tab("clients", "Clients")}
      </nav>
      <form action="/pro/admin/comptes" className="pro-toolbar" method="get">
        {s.vue ? <input name="vue" type="hidden" value={s.vue} /> : null}
        <input defaultValue={s.q} name="q" placeholder="Entreprise, contact, ville…" type="search" />
        <button className="pro-btn" type="submit">
          Rechercher
        </button>
      </form>
      {list.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Entreprise</th>
                <th>Activité</th>
                <th>Niveau</th>
                <th>Conseiller</th>
                <th className="num">Devis</th>
                <th className="num">Commandé HT</th>
                <th>Dernière connexion</th>
                <th>État</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link params={{ id: String(c.id) }} to="/pro/admin/comptes/$id">
                      {c.name}
                    </Link>
                    <div className="pro-list-meta">
                      {c.contact} · {c.city ?? ""}
                    </div>
                  </td>
                  <td>{c.activity}</td>
                  <td>{TIERS[c.tier] ?? c.tier}</td>
                  <td>{c.advisor ?? "—"}</td>
                  <td className="num">{c.quotes}</td>
                  <td className="num">{c.orders_value ? fmtMoney(c.orders_value) : "—"}</td>
                  <td>{c.last_activity ? fmtDate(c.last_activity) : "—"}</td>
                  <td>{c.pending ? <Badge label="À valider" status="pending" /> : <Badge label="Actif" status="active" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucun compte">Les demandes d'accès arrivent ici dès qu'un professionnel s'inscrit sur /pro/inscription.</Empty>
      )}
    </>
  );
}
