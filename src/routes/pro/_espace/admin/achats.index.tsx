import { createFileRoute, Link } from "@tanstack/react-router";

import { ExportButton, money } from "@/components/glam/admin-ui";
import { Badge, Empty, fmtDate, PageHead } from "@/components/glam/pro-ui";
import { exportFn } from "@/lib/admin/import.functions";
import { PURCHASE_STATUS } from "@/lib/admin/options";
import { purchasesFn } from "@/lib/admin/stock.functions";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/achats/")({
  loader: () => purchasesFn(),
  head: () => ({ meta: [{ title: "Achats · Stocks | GLAM lighting" }] }),
  component: Purchases,
});

const TONE: Record<string, string> = { annulee: "annulee", brouillon: "envoyee", commandee: "en_cours", partielle: "devis_envoye", recue: "livree" };

function Purchases() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "stocks", "edit");
  return (
    <>
      <PageHead kicker="Stocks & achats" lead="Vos commandes aux fabricants. À la réception, les pièces entrent en stock et le prix d'achat moyen se met à jour." title="Achats">
        {d.costs ? <ExportButton filename="glam-achats.xlsx" load={() => exportFn({ data: { type: "achats" } })} /> : null}
        {edit ? (
          <Link className="pro-btn" params={{ id: "nouveau" }} to="/pro/admin/achats/$id">
            Nouvel achat
          </Link>
        ) : null}
      </PageHead>
      {d.rows.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>N°</th>
                <th>Fournisseur</th>
                <th>Commandé le</th>
                <th>Arrivée prévue</th>
                <th className="num">Pièces reçues</th>
                {d.costs ? <th className="num">Montant</th> : null}
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link params={{ id: String(p.id) }} to="/pro/admin/achats/$id">
                      {p.number}
                    </Link>
                  </td>
                  <td>{p.supplier ?? ""}</td>
                  <td>{p.ordered_at ? fmtDate(p.ordered_at) : ""}</td>
                  <td className={p.expected_at && p.status === "commandee" && p.expected_at < new Date().toISOString().slice(0, 10) ? "ax-red" : ""}>{p.expected_at ? fmtDate(p.expected_at) : ""}</td>
                  <td className="num">
                    {p.received ?? 0} / {p.pieces ?? 0}
                  </td>
                  {d.costs ? <td className="num">{p.total != null ? money(p.total) : ""}</td> : null}
                  <td>
                    <Badge label={PURCHASE_STATUS[p.status as keyof typeof PURCHASE_STATUS] ?? p.status} status={TONE[p.status] ?? "envoyee"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucun achat">Préparez une commande fournisseur : choisissez les produits, les quantités et les prix d'achat.</Empty>
      )}
    </>
  );
}
