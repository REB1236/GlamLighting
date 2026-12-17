import { createFileRoute, Link } from "@tanstack/react-router";

import { mad } from "@/components/glam/admin-ui";
import { Empty, fmtDate, PageHead, useAction } from "@/components/glam/pro-ui";
import { DELIVERY } from "@/lib/admin/options";
import { deliveriesFn, markDeliveredFn } from "@/lib/admin/sales.functions";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/livraisons")({
  loader: () => deliveriesFn(),
  head: () => ({ meta: [{ title: "Livraisons · Commandes | GLAM lighting" }] }),
  component: Deliveries,
});

const ORDER_STATUS: Record<string, string> = { confirmee: "Confirmée", en_preparation: "En préparation", expediee: "Expédiée" };

function Deliveries() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "commandes", "edit");
  const { act } = useAction();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHead kicker="Commandes" lead="Ce qui reste à livrer ou à poser, côté showroom et côté clients pros." title="Livraisons" />
      <section className="pro-panel">
        <h2 className="pro-h2">Ventes showroom à livrer ({d.sales.length})</h2>
        {d.sales.length ? (
          <ul className="pro-list">
            {d.sales.map((s) => (
              <li key={s.id}>
                <span className="pro-list-main">
                  <Link params={{ id: String(s.id) }} to="/pro/admin/ventes/$id">
                    {s.number} · {s.contact ?? s.customer_name ?? "Client"}
                  </Link>
                  <span className="pro-list-meta">
                    {DELIVERY[s.delivery as keyof typeof DELIVERY]} · {s.delivery_address ?? "adresse à préciser"}
                    {s.phone ? (
                      <>
                        {" · "}
                        <a href={`tel:${s.phone.replace(/\s/g, "")}`}>{s.phone}</a>
                      </>
                    ) : null}
                  </span>
                </span>
                <span className="pro-head-actions">
                  <span className={s.delivery_date && s.delivery_date < today ? "ax-red" : "pro-muted"}>{s.delivery_date ? fmtDate(s.delivery_date) : "date à fixer"}</span>
                  <span className="pro-muted">{mad(s.total_ttc)}</span>
                  {edit ? (
                    <button className="pro-btn-line" onClick={() => act(() => markDeliveredFn({ data: { id: s.id } }))} type="button">
                      Livrée
                    </button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="Rien à livrer" />
        )}
      </section>
      <section className="pro-panel">
        <div className="pro-panel-head">
          <h2 className="pro-h2">Commandes pros en cours ({d.orders.length})</h2>
          <Link className="pro-link" to="/pro/admin/commandes">
            Gérer
          </Link>
        </div>
        {d.orders.length ? (
          <ul className="pro-list">
            {d.orders.map((o) => (
              <li key={o.id}>
                <span className="pro-list-main">
                  <span className="pro-list-title">
                    {o.number} · {o.company}
                  </span>
                  <span className="pro-list-meta">
                    {ORDER_STATUS[o.status] ?? o.status}
                    {o.delivery_address ? ` · ${o.delivery_address}` : ""}
                  </span>
                </span>
                <span className="pro-list-meta">
                  {o.eta ? `prévue ${o.eta}` : ""}
                  {o.total_ht ? ` · ${mad(o.total_ht)} HT` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pro-muted">Aucune commande pro en cours.</p>
        )}
      </section>
    </>
  );
}
