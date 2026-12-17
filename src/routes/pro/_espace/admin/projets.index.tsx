import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { Badge, Empty, fmtDate, PageHead } from "@/components/glam/pro-ui";
import { adminProjectsFn } from "@/lib/admin/catalogue.functions";

export const Route = createFileRoute("/pro/_espace/admin/projets/")({
  loader: () => adminProjectsFn(),
  head: () => ({ meta: [{ title: "Projets · Administration | GLAM lighting" }] }),
  component: Projects,
});

const STATUS: Record<string, string> = { en_cours: "En cours", termine: "Terminé", archive: "Archivé" };

function Projects() {
  const rows = Route.useLoaderData();
  const [status, setStatus] = useState("");
  const list = rows.filter((r) => !status || r.status === status);
  return (
    <>
      <PageHead kicker="Projets" lead="Les projets créés par les architectes et décorateurs dans leur espace pro, avec leurs sélections de luminaires." title="Projets clients" />
      <div className="pro-chips" style={{ marginBottom: "1rem" }}>
        {[["", "Tous"], ...Object.entries(STATUS)].map(([k, v]) => (
          <button aria-pressed={status === k} key={k} onClick={() => setStatus(k)} type="button">
            {v} ({k ? rows.filter((r) => r.status === k).length : rows.length})
          </button>
        ))}
      </div>
      {list.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Projet</th>
                <th>Société</th>
                <th>Lieu</th>
                <th className="num">Pièces</th>
                <th className="num">Devis</th>
                <th>Échéance</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link params={{ id: String(p.id) }} to="/pro/admin/projets/$id">
                      {p.name}
                    </Link>
                    <div className="pro-muted pro-small">{[p.kind, p.client, p.budget].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td>{p.company}</td>
                  <td>{p.location ?? ""}</td>
                  <td className="num">{p.pieces ?? 0}</td>
                  <td className="num">{p.quotes}</td>
                  <td>{p.target_date ? fmtDate(p.target_date) : ""}</td>
                  <td>
                    <Badge label={STATUS[p.status] ?? p.status} status={p.status} />
                    <div className="pro-muted pro-small">maj {fmtDate(p.updated_at)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucun projet">Les projets apparaissent ici dès qu'un professionnel en crée un dans son espace.</Empty>
      )}
    </>
  );
}
