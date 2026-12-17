import { createFileRoute, Link } from "@tanstack/react-router";

import { Badge, Empty, fmtDate, fmtMoney, PageHead } from "@/components/glam/pro-ui";
import { listQuotesFn, QUOTE_STATUS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/devis/")({
  loader: () => listQuotesFn(),
  head: () => ({ meta: [{ title: "Devis · Espace pro | GLAM lighting" }] }),
  component: Quotes,
});

function Quotes() {
  const list = Route.useLoaderData();
  return (
    <>
      <PageHead kicker="Suivi commercial" lead="Vos demandes de devis et de prix, et les devis envoyés par votre conseiller." title="Devis">
        <Link className="pro-btn" to="/pro/projets">
          Demander un devis depuis un projet
        </Link>
      </PageHead>
      {list.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Numéro</th>
                <th>Projet</th>
                <th className="num">Lignes</th>
                <th className="num">Montant HT</th>
                <th>Mise à jour</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {list.map((q) => (
                <tr key={q.id}>
                  <td>
                    <Link params={{ id: String(q.id) }} to="/pro/devis/$id">
                      {q.number}
                    </Link>
                    <div className="pro-list-meta">{q.kind === "prix" ? "Demande de prix" : "Demande de devis"}</div>
                  </td>
                  <td>{q.project ?? "—"}</td>
                  <td className="num">{q.lines}</td>
                  <td className="num">{q.total_ht != null && ["devis_envoye", "accepte"].includes(q.status) ? fmtMoney(q.total_ht) : "—"}</td>
                  <td>{fmtDate(q.updated_at)}</td>
                  <td>
                    <Badge label={QUOTE_STATUS[q.status] ?? q.status} status={q.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          action={
            <Link className="pro-btn" to="/pro/catalogue">
              Parcourir le catalogue
            </Link>
          }
          title="Aucune demande"
        >
          Composez une sélection dans un projet, puis transformez-la en demande de devis globale.
        </Empty>
      )}
    </>
  );
}
