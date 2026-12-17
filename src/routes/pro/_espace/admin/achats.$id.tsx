import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { ArticlePicker, money, Options, ReadOnlyNote } from "@/components/glam/admin-ui";
import { fmtDate, Notice, numOrNull, PageHead, useAction } from "@/components/glam/pro-ui";
import { PURCHASE_STATUS } from "@/lib/admin/options";
import { purchaseFn, receivePurchaseFn, savePurchaseFn } from "@/lib/admin/stock.functions";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/achats/$id")({
  loader: ({ params }) => purchaseFn({ data: { id: params.id === "nouveau" ? 0 : Number(params.id) || 0 } }),
  head: () => ({ meta: [{ title: "Achat · Stocks | GLAM lighting" }] }),
  component: Purchase,
});

interface Line {
  key: string;
  id?: number;
  item_id: number | null;
  product_id: number | null;
  ref: string | null;
  label: string;
  qty: string;
  qty_received: number;
  unit_cost: string;
}

function Purchase() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "stocks", "edit");
  const navigate = useNavigate();
  const save = useAction();
  const recv = useAction();
  const p = d.purchase;
  const [lines, setLines] = useState<Line[]>(
    d.lines.map((l) => ({ ...l, key: `l${l.id}`, qty: String(l.qty), unit_cost: l.unit_cost != null ? String(l.unit_cost) : "" })),
  );
  const [head, setHead] = useState({
    expected_at: p?.expected_at ?? "",
    extra_costs: p?.extra_costs != null ? String(p.extra_costs) : "",
    notes: p?.notes ?? "",
    ordered_at: p?.ordered_at ?? "",
    status: (p?.status ?? "brouillon") as keyof typeof PURCHASE_STATUS,
    supplier_id: p?.supplier_id ? String(p.supplier_id) : "",
  });
  const [receive, setReceive] = useState<Record<number, string>>({});
  const [ok, setOk] = useState<string | null>(null);
  const total = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (numOrNull(l.unit_cost) ?? 0), 0) + (numOrNull(head.extra_costs) ?? 0);
  const set = (k: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...patch } : l)));
  const locked = !edit || head.status === "annulee";
  const toReceive = d.lines.filter((l) => l.qty_received < l.qty);

  async function submit() {
    setOk(null);
    const r = await save.act(() =>
      savePurchaseFn({
        data: {
          expected_at: head.expected_at || null,
          extra_costs: d.costs ? numOrNull(head.extra_costs) : (p?.extra_costs ?? null),
          id: p?.id ?? 0,
          lines: lines
            .filter((l) => l.label.trim())
            .map((l) => ({
              item_id: l.item_id,
              label: l.label.trim(),
              product_id: l.product_id,
              qty: Math.max(1, Math.round(Number(l.qty) || 1)),
              ref: l.ref,
              unit_cost: d.costs ? numOrNull(l.unit_cost) : null,
            })),
          notes: head.notes,
          ordered_at: head.ordered_at || null,
          status: head.status,
          supplier_id: head.supplier_id ? Number(head.supplier_id) : null,
        },
      }),
    );
    if (r) {
      setOk("Achat enregistré.");
      if (!p) await navigate({ params: { id: String(r.id) }, to: "/pro/admin/achats/$id" });
    }
  }

  return (
    <>
      <PageHead kicker="Stocks & achats" title={p ? `Achat ${p.number}` : "Nouvel achat"}>
        <Link className="pro-btn-line" to="/pro/admin/achats">
          ← Achats
        </Link>
      </PageHead>
      <ReadOnlyNote show={!edit} />
      {ok ? <Notice tone="ok">{ok}</Notice> : null}
      {save.error ? <Notice tone="error">{save.error}</Notice> : null}
      <section className="pro-panel">
        <div className="pro-form">
          <label className="pro-field">
            <span className="pro-label">Fournisseur</span>
            <select disabled={locked} onChange={(e) => setHead({ ...head, supplier_id: e.target.value })} value={head.supplier_id}>
              <option value="">—</option>
              {d.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.currency})
                </option>
              ))}
            </select>
            {edit && !d.suppliers.length ? (
              <span className="pro-hint">
                <Link to="/pro/admin/fournisseurs">Ajoutez d'abord un fournisseur</Link>
              </span>
            ) : null}
          </label>
          <label className="pro-field">
            <span className="pro-label">Statut</span>
            <select disabled={!edit} onChange={(e) => setHead({ ...head, status: e.target.value as keyof typeof PURCHASE_STATUS })} value={head.status}>
              <Options options={PURCHASE_STATUS} />
            </select>
          </label>
          <label className="pro-field">
            <span className="pro-label">Commandé le</span>
            <input disabled={locked} onChange={(e) => setHead({ ...head, ordered_at: e.target.value })} type="date" value={head.ordered_at} />
          </label>
          <label className="pro-field">
            <span className="pro-label">Arrivée prévue</span>
            <input disabled={locked} onChange={(e) => setHead({ ...head, expected_at: e.target.value })} type="date" value={head.expected_at} />
          </label>
          {d.costs ? (
            <label className="pro-field">
              <span className="pro-label">Frais en plus (transport, douane, transit) en MAD</span>
              <input disabled={locked} inputMode="decimal" onChange={(e) => setHead({ ...head, extra_costs: e.target.value })} value={head.extra_costs} />
              <span className="pro-hint">Répartis sur chaque pièce dans le prix d'achat.</span>
            </label>
          ) : null}
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Notes</span>
            <textarea disabled={locked} onChange={(e) => setHead({ ...head, notes: e.target.value })} rows={2} value={head.notes} />
          </label>
        </div>
      </section>

      <section className="pro-panel">
        <h2 className="pro-h2">Articles commandés</h2>
        {!locked ? (
          <ArticlePicker
            onPick={(a) =>
              setLines((ls) => [
                ...ls,
                { item_id: a.item_id, key: `n${Date.now()}`, label: a.label, product_id: a.product_id, qty: "1", qty_received: 0, ref: a.ref, unit_cost: a.cost != null ? String(a.cost) : "" },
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
                  {d.costs ? <th className="num">Prix d'achat unitaire</th> : null}
                  {d.costs ? <th className="num">Total</th> : null}
                  <th className="num">Reçu</th>
                  <th aria-label="Retirer" />
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.key}>
                    <td>
                      <input aria-label="Désignation" disabled={locked} onChange={(e) => set(l.key, { label: e.target.value })} value={l.label} />
                      {l.ref ? <div className="pro-muted pro-small">{l.ref}</div> : null}
                    </td>
                    <td className="num">
                      <input aria-label="Quantité" className="ax-num" disabled={locked} inputMode="numeric" onChange={(e) => set(l.key, { qty: e.target.value })} value={l.qty} />
                    </td>
                    {d.costs ? (
                      <td className="num">
                        <input aria-label="Prix d'achat" className="ax-num" disabled={locked} inputMode="decimal" onChange={(e) => set(l.key, { unit_cost: e.target.value })} value={l.unit_cost} />
                      </td>
                    ) : null}
                    {d.costs ? <td className="num">{money((Number(l.qty) || 0) * (numOrNull(l.unit_cost) ?? 0))}</td> : null}
                    <td className="num">{l.qty_received}</td>
                    <td>
                      {!locked && !l.qty_received ? (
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
            Cherchez un produit du catalogue ci-dessus pour l'ajouter.
          </p>
        )}
        {!locked ? (
          <button
            className="pro-btn-line"
            onClick={() => setLines((ls) => [...ls, { item_id: null, key: `n${Date.now()}`, label: "", product_id: null, qty: "1", qty_received: 0, ref: null, unit_cost: "" }])}
            style={{ marginTop: "0.75rem" }}
            type="button"
          >
            + Article hors catalogue
          </button>
        ) : null}
        <div className="ax-totals">
          {d.costs ? (
            <p>
              Total achat : <strong>{money(total)}</strong>
            </p>
          ) : null}
          {edit ? (
            <button className="pro-btn" disabled={save.busy} onClick={submit} type="button">
              {p ? "Enregistrer" : "Créer l'achat"}
            </button>
          ) : null}
        </div>
      </section>

      {p && edit && toReceive.length && p.status !== "annulee" && p.status !== "brouillon" ? (
        <section className="pro-panel">
          <h2 className="pro-h2">Réception</h2>
          <p className="pro-muted">Indiquez ce qui est arrivé : les pièces entrent en stock immédiatement.</p>
          {recv.error ? <Notice tone="error">{recv.error}</Notice> : null}
          <ul className="pro-list">
            {toReceive.map((l) => (
              <li key={l.id}>
                <span className="pro-list-main">
                  <span className="pro-list-title">{l.label}</span>
                  <span className="pro-list-meta">
                    reçu {l.qty_received} sur {l.qty}
                  </span>
                </span>
                <input
                  aria-label={`Pièces reçues : ${l.label}`}
                  className="ax-num"
                  inputMode="numeric"
                  onChange={(e) => setReceive({ ...receive, [l.id]: e.target.value })}
                  placeholder={String(l.qty - l.qty_received)}
                  value={receive[l.id] ?? ""}
                />
              </li>
            ))}
          </ul>
          <div className="ax-totals">
            <button
              className="pro-btn-line"
              onClick={() => setReceive(Object.fromEntries(toReceive.map((l) => [l.id, String(l.qty - l.qty_received)])))}
              type="button"
            >
              Tout est arrivé
            </button>
            <button
              className="pro-btn"
              disabled={recv.busy}
              onClick={async () => {
                const payload = Object.entries(receive)
                  .map(([lineId, q]) => ({ lineId: Number(lineId), qty: Math.round(Number(q) || 0) }))
                  .filter((x) => x.qty > 0);
                if (!payload.length) return;
                const r = await recv.act(() => receivePurchaseFn({ data: { id: p.id, lines: payload } }));
                if (r) {
                  setReceive({});
                  setOk(`${r.moved} pièce(s) entrée(s) en stock.`);
                  window.location.reload();
                }
              }}
              type="button"
            >
              Valider la réception
            </button>
          </div>
        </section>
      ) : null}
      {p?.received_at ? <p className="pro-muted">Réception complète le {fmtDate(p.received_at)}.</p> : null}
    </>
  );
}
