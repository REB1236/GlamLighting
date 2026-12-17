import { createFileRoute, Link } from "@tanstack/react-router";

import { Badge, Empty, fmtDate, fmtMoney, PageHead } from "@/components/glam/pro-ui";
import { listOrdersFn, ORDER_STATUS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/commandes/")({
  loader: () => listOrdersFn(),
  head: () => ({ meta: [{ title: "Commandes · Espace pro | GLAM lighting" }] }),
  component: Orders,
});

function Orders() {
  const list = Route.useLoaderData();
  return (
    <>
      <PageHead kicker="Suivi logistique" lead="Commandes confirmées, délais et livraisons." title="Commandes" />
      {list.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Commande</th>
                <th>Devis</th>
                <th className="num">Montant HT</th>
                <th>Livraison estimée</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {list.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link params={{ id: String(o.id) }} to="/pro/commandes/$id">
                      {o.number}
                    </Link>
                    <div className="pro-list-meta">{fmtDate(o.created_at)}</div>
                  </td>
                  <td>{o.quote ?? "—"}</td>
                  <td className="num">{o.total_ht != null ? fmtMoney(o.total_ht) : "—"}</td>
                  <td>{o.eta ?? "À confirmer"}</td>
                  <td>
                    <Badge label={ORDER_STATUS[o.status] ?? o.status} status={o.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucune commande">Une commande est créée quand vous acceptez un devis et que l'équipe GLAM la confirme.</Empty>
      )}
    </>
  );
}
