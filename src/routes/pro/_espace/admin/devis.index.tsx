import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { Badge, Empty, fmtDate, fmtMoney, PageHead } from "@/components/glam/pro-ui";
import { adminQuotesFn } from "@/lib/pro/admin.functions";
import { QUOTE_STATUS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/admin/devis/")({
  validateSearch: z.object({ statut: z.string().max(20).optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => adminQuotesFn({ data: { status: deps.statut } }),
  head: () => ({ meta: [{ title: "Devis · Administration | GLAM lighting" }] }),
  component: AdminQuotes,
});

function AdminQuotes() {
  const list = Route.useLoaderData();
  const s = Route.useSearch();
  return (
    <>
      <PageHead kicker="Administration" lead="Chiffrez les demandes ligne par ligne, envoyez le devis, puis créez la commande une fois accepté." title="Devis" />
      <nav className="pro-tabs">
        <a aria-current={!s.statut ? "page" : undefined} href="/pro/admin/devis">
          Tous
        </a>
        {Object.entries(QUOTE_STATUS).map(([k, v]) => (
          <a aria-current={s.statut === k ? "page" : undefined} href={`/pro/admin/devis?statut=${k}`} key={k}>
            {v}
          </a>
        ))}
      </nav>
      {list.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Numéro</th>
                <th>Client</th>
                <th>Projet</th>
                <th className="num">Lignes</th>
                <th className="num">Montant HT</th>
                <th>Reçu le</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {list.map((q) => (
                <tr key={q.id}>
                  <td>
                    <Link params={{ id: String(q.id) }} to="/pro/admin/devis/$id">
                      {q.number}
                    </Link>
                    <div className="pro-list-meta">{q.kind === "prix" ? "Prix personnalisé" : "Devis"}</div>
                  </td>
                  <td>
                    <Link params={{ id: String(q.company_id) }} to="/pro/admin/comptes/$id">
                      {q.company}
                    </Link>
                  </td>
                  <td>{q.project ?? "—"}</td>
                  <td className="num">{q.lines}</td>
                  <td className="num">{q.total_ht != null ? fmtMoney(q.total_ht) : "—"}</td>
                  <td>{fmtDate(q.created_at)}</td>
                  <td>
                    <Badge label={QUOTE_STATUS[q.status] ?? q.status} status={q.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucun devis">Les demandes des professionnels apparaissent ici.</Empty>
      )}
    </>
  );
}
