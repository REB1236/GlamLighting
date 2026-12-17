import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { ArticlePicker, ContactPicker, money, Options, ReadOnlyNote, todayIso } from "@/components/glam/admin-ui";
import { Notice, numOrNull, PageHead, useAction } from "@/components/glam/pro-ui";
import { contactFn, contactName } from "@/lib/admin/crm.functions";
import { DELIVERY, PAYMENTS, SALE_CHANNELS, SALE_STATUS } from "@/lib/admin/options";
import { saleFn, saveSaleFn } from "@/lib/admin/sales.functions";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/ventes/$id")({
  validateSearch: z.object({ contact: z.coerce.number().int().positive().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ contact: search.contact }),
  loader: async ({ params, deps }) => {
    const sale = await saleFn({ data: { id: params.id === "nouveau" ? 0 : Number(params.id) || 0 } });
    const preset = !sale.sale && deps.contact ? (await contactFn({ data: { id: deps.contact } }).catch(() => null))?.contact : null;
    return { ...sale, preset: preset ? { id: preset.id, name: contactName(preset) } : null };
  },
  head: () => ({ meta: [{ title: "Vente · Commandes | GLAM lighting" }] }),
  component: SalePage,
});

interface Line {
  key: string;
  item_id: number | null;
  product_id: number | null;
  ref: string | null;
  brand: string | null;
  label: string;
  qty: string;
  unit_price: string;
  stock: number | null;
  cost: number | null;
}

function SalePage() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "commandes", "edit");
  const navigate = useNavigate();
  const save = useAction();
  const s = d.sale;
  const [lines, setLines] = useState<Line[]>(
    d.lines.map((l) => ({ ...l, cost: l.unit_cost, key: `l${l.id}`, qty: String(l.qty), stock: null, unit_price: String(l.unit_price) })),
  );
  const [contact, setContact] = useState<{ id: number; name: string } | null>(s?.contact_id ? { id: s.contact_id, name: s.contact ?? "Contact" } : d.preset);
  const [f, setF] = useState({
    channel: (s?.channel ?? "showroom") as keyof typeof SALE_CHANNELS,
    customer_name: s?.customer_name ?? "",
    delivery: (s?.delivery ?? "emportee") as keyof typeof DELIVERY,
    delivery_address: s?.delivery_address ?? "",
    delivery_date: s?.delivery_date ?? "",
    discount: s?.discount != null ? String(s.discount) : "",
    notes: s?.notes ?? "",
    paid: s?.paid != null ? String(s.paid) : "",
    payment: (s?.payment ?? "carte") as keyof typeof PAYMENTS,
    sold_at: s?.sold_at ?? todayIso(),
    status: (s?.status ?? "payee") as keyof typeof SALE_STATUS,
    user_id: s?.user_id ? String(s.user_id) : String(d.me),
  });
  const [ok, setOk] = useState<string | null>(null);
  const gross = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (numOrNull(l.unit_price) ?? 0), 0);
  const total = Math.max(0, gross - (numOrNull(f.discount) ?? 0));
  const cost = lines.reduce((a, l) => a + (l.cost != null ? (Number(l.qty) || 0) * l.cost : 0), 0);
  const allCosted = lines.length > 0 && lines.every((l) => l.cost != null);
  const set = (k: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...patch } : l)));
  const ro = !edit;

  async function submit() {
    setOk(null);
    const r = await save.act(() =>
      saveSaleFn({
        data: {
          channel: f.channel,
          contact_id: contact?.id ?? null,
          customer_name: contact ? undefined : f.customer_name,
          delivery: f.delivery,
          delivery_address: f.delivery_address,
          delivery_date: f.delivery_date || null,
          discount: numOrNull(f.discount),
          id: s?.id ?? 0,
          lines: lines
            .filter((l) => l.label.trim())
            .map((l) => ({
              brand: l.brand,
              item_id: l.item_id,
              label: l.label.trim(),
              product_id: l.product_id,
              qty: Math.max(1, Math.round(Number(l.qty) || 1)),
              ref: l.ref,
              unit_price: numOrNull(l.unit_price) ?? 0,
            })),
          notes: f.notes,
          paid: f.status === "acompte" ? numOrNull(f.paid) : f.status === "payee" ? total : f.status === "a_payer" ? 0 : null,
          payment: f.payment,
          sold_at: f.sold_at,
          status: f.status,
          user_id: f.user_id ? Number(f.user_id) : null,
        },
      }),
    );
    if (r) {
      setOk(`Vente ${r.number} enregistrée.`);
      if (!s) await navigate({ params: { id: String(r.id) }, search: {}, to: "/pro/admin/ventes/$id" });
    }
  }

  return (
    <>
      <PageHead kicker="Commandes" title={s ? `Vente ${s.number}` : "Nouvelle vente"}>
        <Link className="pro-btn-line" to="/pro/admin/ventes">
          ← Ventes
        </Link>
        {s ? (
          <button className="pro-btn-line" onClick={() => window.print()} type="button">
            Imprimer
          </button>
        ) : null}
      </PageHead>
      <ReadOnlyNote show={ro} />
      {ok ? <Notice tone="ok">{ok}</Notice> : null}
      {save.error ? <Notice tone="error">{save.error}</Notice> : null}

      <section className="pro-panel">
        <h2 className="pro-h2">Articles</h2>
        {!ro ? (
          <ArticlePicker
            onPick={(a) =>
              setLines((ls) => [
                ...ls,
                {
                  brand: a.brand,
                  cost: a.cost,
                  item_id: a.item_id,
                  key: `n${Date.now()}`,
                  label: a.label,
                  product_id: a.product_id,
                  qty: "1",
                  ref: a.ref,
                  stock: a.qty,
                  unit_price: a.price != null ? String(a.price) : "",
                },
              ])
            }
          />
        ) : null}
        {lines.length ? (
          <div className="pro-table-wrap" style={{ marginTop: "1rem" }}>
            <table className="pro-table ax-lines">
              <thead>
                <tr>
                  <th>Article</th>
                  <th className="num">Quantité</th>
                  <th className="num">Prix unitaire TTC</th>
                  <th className="num">Total</th>
                  <th aria-label="Retirer" />
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.key}>
                    <td>
                      <input aria-label="Désignation" disabled={ro} onChange={(e) => set(l.key, { label: e.target.value })} value={l.label} />
                      <div className="pro-muted pro-small">
                        {[l.brand, l.ref].filter(Boolean).join(" · ")}
                        {l.stock != null ? <span className={l.stock < (Number(l.qty) || 0) ? "ax-red" : ""}> · {l.stock} en stock</span> : null}
                      </div>
                    </td>
                    <td className="num">
                      <input aria-label="Quantité" className="ax-num" disabled={ro} inputMode="numeric" onChange={(e) => set(l.key, { qty: e.target.value })} value={l.qty} />
                    </td>
                    <td className="num">
                      <input aria-label="Prix unitaire" className="ax-num" disabled={ro} inputMode="decimal" onChange={(e) => set(l.key, { unit_price: e.target.value })} placeholder="0,00" value={l.unit_price} />
                    </td>
                    <td className="num">{money((Number(l.qty) || 0) * (numOrNull(l.unit_price) ?? 0))}</td>
                    <td>
                      {!ro ? (
                        <button aria-label="Retirer la ligne" className="pro-icon-btn" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} type="button">
                          ×
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="pro-muted" style={{ marginTop: "1rem" }}>
            Cherchez un produit par son nom, sa référence ou sa marque.
          </p>
        )}
        {!ro ? (
          <button
            className="pro-btn-line"
            onClick={() => setLines((ls) => [...ls, { brand: null, cost: null, item_id: null, key: `n${Date.now()}`, label: "", product_id: null, qty: "1", ref: null, stock: null, unit_price: "" }])}
            style={{ marginTop: "0.75rem" }}
            type="button"
          >
            + Article libre (pose, livraison, pièce hors catalogue…)
          </button>
        ) : null}
        <div className="ax-totals">
          <label className="ax-inline">
            Remise (MAD)
            <input className="ax-num" disabled={ro} inputMode="decimal" onChange={(e) => setF({ ...f, discount: e.target.value })} value={f.discount} />
          </label>
          <p>
            Total TTC : <strong>{money(total)}</strong>
            {d.costs && allCosted ? <span className="pro-muted"> · marge HT {money(total / 1.2 - cost)}</span> : null}
          </p>
        </div>
      </section>

      <div className="pro-grid-2">
        <section className="pro-panel">
          <h2 className="pro-h2">Client</h2>
          <div className="pro-form">
            <div className="pro-field pro-field-wide">
              <span className="pro-label">Contact du CRM</span>
              {ro ? <span>{contact?.name ?? "—"}</span> : <ContactPicker onChange={setContact} value={contact} />}
              {!contact && !ro ? (
                <span className="pro-hint">
                  Nouveau client ? <Link params={{ id: "nouveau" }} to="/pro/admin/crm/$id">Créez sa fiche</Link>, ou notez simplement son nom ci-dessous.
                </span>
              ) : null}
            </div>
            {!contact ? (
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Nom du client (sans fiche)</span>
                <input disabled={ro} onChange={(e) => setF({ ...f, customer_name: e.target.value })} placeholder="Client de passage" value={f.customer_name} />
              </label>
            ) : null}
            <label className="pro-field">
              <span className="pro-label">Date de vente</span>
              <input disabled={ro} onChange={(e) => setF({ ...f, sold_at: e.target.value })} type="date" value={f.sold_at} />
            </label>
            <label className="pro-field">
              <span className="pro-label">Canal</span>
              <select disabled={ro} onChange={(e) => setF({ ...f, channel: e.target.value as keyof typeof SALE_CHANNELS })} value={f.channel}>
                <Options options={SALE_CHANNELS} />
              </select>
            </label>
            <label className="pro-field">
              <span className="pro-label">Vendeur</span>
              <select disabled={ro} onChange={(e) => setF({ ...f, user_id: e.target.value })} value={f.user_id}>
                {d.team.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>
        <section className="pro-panel">
          <h2 className="pro-h2">Paiement et livraison</h2>
          <div className="pro-form">
            <label className="pro-field">
              <span className="pro-label">Statut</span>
              <select disabled={ro} onChange={(e) => setF({ ...f, status: e.target.value as keyof typeof SALE_STATUS })} value={f.status}>
                <Options options={SALE_STATUS} />
              </select>
            </label>
            <label className="pro-field">
              <span className="pro-label">Moyen de paiement</span>
              <select disabled={ro} onChange={(e) => setF({ ...f, payment: e.target.value as keyof typeof PAYMENTS })} value={f.payment}>
                <Options options={PAYMENTS} />
              </select>
            </label>
            {f.status === "acompte" ? (
              <label className="pro-field">
                <span className="pro-label">Montant déjà encaissé (MAD)</span>
                <input disabled={ro} inputMode="decimal" onChange={(e) => setF({ ...f, paid: e.target.value })} value={f.paid} />
                <span className="pro-hint">Reste : {money(Math.max(0, total - (numOrNull(f.paid) ?? 0)))}</span>
              </label>
            ) : null}
            <label className="pro-field">
              <span className="pro-label">Livraison</span>
              <select disabled={ro} onChange={(e) => setF({ ...f, delivery: e.target.value as keyof typeof DELIVERY })} value={f.delivery}>
                <Options options={DELIVERY} />
              </select>
            </label>
            {f.delivery !== "emportee" ? (
              <>
                <label className="pro-field">
                  <span className="pro-label">Date de livraison</span>
                  <input disabled={ro} onChange={(e) => setF({ ...f, delivery_date: e.target.value })} type="date" value={f.delivery_date} />
                </label>
                <label className="pro-field pro-field-wide">
                  <span className="pro-label">Adresse</span>
                  <input disabled={ro} onChange={(e) => setF({ ...f, delivery_address: e.target.value })} value={f.delivery_address} />
                </label>
              </>
            ) : null}
            <label className="pro-field pro-field-wide">
              <span className="pro-label">Notes</span>
              <textarea disabled={ro} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} value={f.notes} />
            </label>
          </div>
        </section>
      </div>
      {!ro ? (
        <div className="ax-sticky">
          <span>
            {lines.length} ligne(s) · <strong>{money(total)}</strong>
          </span>
          <button className="pro-btn" disabled={save.busy || !lines.length} onClick={submit} type="button">
            {save.busy ? "Enregistrement…" : s ? "Enregistrer les modifications" : "Enregistrer la vente"}
          </button>
        </div>
      ) : null}
    </>
  );
}
