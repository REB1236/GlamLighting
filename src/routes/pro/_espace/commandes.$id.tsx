import { createFileRoute, Link } from "@tanstack/react-router";

import { Badge, fmtDate, fmtMoney, PageHead, whatsappLink } from "@/components/glam/pro-ui";
import { getOrderFn, ORDER_STATUS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/commandes/$id")({
  loader: ({ params }) => getOrderFn({ data: { id: Number(params.id) } }),
  head: ({ loaderData }) => ({ meta: [{ title: `Commande ${String(loaderData?.order.number ?? "")} · Espace pro | GLAM lighting` }] }),
  component: Order,
});

const FLOW = ["confirmee", "en_preparation", "expediee", "livree"];

function Order() {
  const { order: o, events, lines } = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const at = FLOW.indexOf(o.status);
  const wa = whatsappLink(me.advisor?.whatsapp, `Bonjour, je vous contacte au sujet de la commande ${String(o.number)}.`);
  return (
    <>
      <PageHead kicker="Commande" lead={`Passée le ${fmtDate(String(o.created_at))}${o.quote_number ? ` · devis ${String(o.quote_number)}` : ""}`} title={String(o.number)}>
        <Badge label={ORDER_STATUS[o.status] ?? o.status} status={o.status} />
        {wa ? (
          <a className="pro-btn" href={wa} rel="noreferrer" target="_blank">
            Une question ? WhatsApp
          </a>
        ) : null}
      </PageHead>
      {o.status !== "annulee" ? (
        <ol className="pro-steps">
          {FLOW.map((s, i) => (
            <li data-done={i <= at} key={s}>
              {ORDER_STATUS[s]}
            </li>
          ))}
        </ol>
      ) : null}
      <div className="pro-grid-2">
        <section>
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Article</th>
                  <th className="num">Qté</th>
                  <th className="num">Total HT</th>
                  <th>Disponibilité</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.id}>
                    <td>
                      {l.label}
                      <div className="pro-list-meta">{[l.ref ? `réf. ${l.ref}` : null, l.space].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="num">{l.qty}</td>
                    <td className="num">{l.unit_price != null ? fmtMoney(l.unit_price * (1 - (l.discount_pct ?? 0) / 100) * l.qty) : "—"}</td>
                    <td>{l.availability ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {o.total_ht != null ? (
            <p style={{ textAlign: "right", fontSize: "1.1rem" }}>
              Total HT <strong style={{ fontWeight: 500 }}>{fmtMoney(Number(o.total_ht))}</strong>
            </p>
          ) : null}
        </section>
        <aside>
          <section className="pro-panel">
            <h2 className="pro-h2">Livraison</h2>
            <dl className="pro-specs">
              <div>
                <dt>Date estimée</dt>
                <dd>{o.eta ? String(o.eta) : "À confirmer"}</dd>
              </div>
              <div>
                <dt>Adresse</dt>
                <dd>{o.delivery_address ? String(o.delivery_address) : "À confirmer"}</dd>
              </div>
              <div>
                <dt>Transporteur</dt>
                <dd>{o.carrier ? String(o.carrier) : "—"}</dd>
              </div>
              <div>
                <dt>Suivi</dt>
                <dd>{o.tracking ? String(o.tracking) : "—"}</dd>
              </div>
            </dl>
          </section>
          <section className="pro-panel">
            <h2 className="pro-h2">Historique</h2>
            <ol className="pro-timeline">
              {events.map((e) => (
                <li key={e.id}>
                  <strong style={{ fontWeight: 400 }}>{ORDER_STATUS[e.status] ?? e.status}</strong>
                  <div className="pro-list-meta">{fmtDate(e.created_at, true)}</div>
                  {e.note ? <div className="pro-small">{e.note}</div> : null}
                </li>
              ))}
            </ol>
          </section>
          <Link className="pro-link" to="/pro/commandes">
            Toutes les commandes
          </Link>
        </aside>
      </div>
    </>
  );
}
