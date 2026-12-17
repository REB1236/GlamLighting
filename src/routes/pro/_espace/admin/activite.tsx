import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { Empty, fmtDate, PageHead } from "@/components/glam/pro-ui";
import { auditLogFn } from "@/lib/admin/staff.functions";

export const Route = createFileRoute("/pro/_espace/admin/activite")({
  validateSearch: z.object({ page: z.coerce.number().int().min(1).optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => auditLogFn({ data: deps }),
  head: () => ({ meta: [{ title: "Journal d'activité · Utilisateurs | GLAM lighting" }] }),
  component: Activity,
});

const AREA: Record<string, string> = {
  ai: "IA",
  auth: "Connexion",
  catalogue: "Catalogue",
  commandes: "Ventes",
  crm: "CRM",
  finance: "Finance",
  marketing: "Marketing",
  media: "Médiathèque",
  settings: "Paramètres",
  stocks: "Stocks",
  users: "Équipe",
};

function Activity() {
  const d = Route.useLoaderData();
  return (
    <>
      <PageHead kicker="Utilisateurs" lead="Qui a fait quoi dans le back-office : ventes, mouvements de stock, imports, changements d'accès…" title="Journal d'activité" />
      {d.rows.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Qui</th>
                <th>Rubrique</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.created_at, true)}</td>
                  <td>{r.name ?? ""}</td>
                  <td>{AREA[r.area] ?? r.area}</td>
                  <td>
                    {r.action}
                    {r.detail ? <div className="pro-muted pro-small">{r.detail}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Rien pour l'instant" />
      )}
      <nav className="pro-pager">
        {d.page > 1 ? <a href={`/pro/admin/activite?page=${d.page - 1}`}>← Plus récent</a> : <span />}
        <span />
        {d.more ? <a href={`/pro/admin/activite?page=${d.page + 1}`}>Plus ancien →</a> : <span />}
      </nav>
    </>
  );
}
