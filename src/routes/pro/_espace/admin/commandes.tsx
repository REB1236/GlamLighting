import { createFileRoute, Link } from "@tanstack/react-router";
import { Fragment, useState } from "react";

import { Badge, Empty, fmtDate, fmtMoney, formValues, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { adminOrdersFn, updateOrderFn } from "@/lib/pro/admin.functions";
import { ORDER_STATUS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/admin/commandes")({
  loader: () => adminOrdersFn(),
  head: () => ({ meta: [{ title: "Commandes · Administration | GLAM lighting" }] }),
  component: AdminOrders,
});

type Status = "confirmee" | "en_preparation" | "expediee" | "livree" | "annulee";

function AdminOrders() {
  const list = Route.useLoaderData();
  const [open, setOpen] = useState<number | null>(null);
  const { act, busy, error } = useAction();
  return (
    <>
      <PageHead kicker="Administration" lead="Mettez à jour l'état, la date estimée et le suivi : le client est notifié à chaque étape." title="Commandes" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {list.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Commande</th>
                <th>Client</th>
                <th className="num">Montant HT</th>
                <th>Livraison estimée</th>
                <th>Statut</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((o) => (
                <Fragment key={o.id}>
                  <tr id={`c${o.id}`}>
                    <td>
                      {o.number}
                      <div className="pro-list-meta">{fmtDate(o.created_at)}</div>
                    </td>
                    <td>
                      <Link params={{ id: String(o.company_id) }} to="/pro/admin/comptes/$id">
                        {o.company}
                      </Link>
                    </td>
                    <td className="num">{o.total_ht != null ? fmtMoney(o.total_ht) : "—"}</td>
                    <td>{o.eta ?? "—"}</td>
                    <td>
                      <Badge label={ORDER_STATUS[o.status] ?? o.status} status={o.status} />
                    </td>
                    <td className="num">
                      <button className="pro-btn-line" onClick={() => setOpen(open === o.id ? null : o.id)} type="button">
                        {open === o.id ? "Fermer" : "Mettre à jour"}
                      </button>
                    </td>
                  </tr>
                  {open === o.id ? (
                    <tr>
                      <td colSpan={6} style={{ background: "var(--g-ivoire)" }}>
                        <form
                          className="pro-form"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const v = formValues(e.currentTarget);
                            const r = await act(() =>
                              updateOrderFn({ data: { carrier: v.carrier, delivery_address: v.addr, eta: v.eta, id: o.id, note: v.note, status: v.status as Status, tracking: v.tracking } }),
                            );
                            if (r) setOpen(null);
                          }}
                        >
                          <label className="pro-field">
                            <span className="pro-label">Statut</span>
                            <select defaultValue={o.status} name="status">
                              {Object.entries(ORDER_STATUS).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="pro-field">
                            <span className="pro-label">Livraison estimée</span>
                            <input defaultValue={o.eta ?? ""} name="eta" />
                          </label>
                          <label className="pro-field">
                            <span className="pro-label">Transporteur</span>
                            <input defaultValue={o.carrier ?? ""} name="carrier" placeholder="Équipe GLAM, transporteur…" />
                          </label>
                          <label className="pro-field">
                            <span className="pro-label">Suivi</span>
                            <input defaultValue={o.tracking ?? ""} name="tracking" placeholder="Numéro ou lien de suivi" />
                          </label>
                          <label className="pro-field pro-field-wide">
                            <span className="pro-label">Adresse de livraison</span>
                            <input defaultValue={o.delivery_address ?? ""} name="addr" />
                          </label>
                          <label className="pro-field pro-field-wide">
                            <span className="pro-label">Note pour le client</span>
                            <input name="note" placeholder="Ex. pièces Masiero arrivées au showroom" />
                          </label>
                          <div className="pro-form-actions">
                            <button className="pro-btn" disabled={busy} type="submit">
                              Enregistrer et notifier
                            </button>
                          </div>
                        </form>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucune commande">Créez une commande depuis un devis accepté.</Empty>
      )}
    </>
  );
}
