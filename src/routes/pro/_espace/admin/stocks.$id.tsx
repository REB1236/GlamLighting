import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { ArticlePicker, money, Options, ReadOnlyNote } from "@/components/glam/admin-ui";
import { fmtDate, formValues, Notice, numOrNull, PageHead, useAction } from "@/components/glam/pro-ui";
import { MOVE_KINDS } from "@/lib/admin/options";
import { deleteStockItemFn, saveStockItemFn, stockItemFn, stockMoveFn } from "@/lib/admin/stock.functions";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/stocks/$id")({
  loader: ({ params }) => stockItemFn({ data: { id: params.id === "nouveau" ? 0 : Number(params.id) || 0 } }),
  head: () => ({ meta: [{ title: "Article · Stocks | GLAM lighting" }] }),
  component: Item,
});

function Item() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "stocks", "edit");
  const navigate = useNavigate();
  const save = useAction();
  const move = useAction();
  const it = d.item;
  const [linked, setLinked] = useState<{ id: number; label: string; ref: string | null; brand: string | null; price: number | null } | null>(
    it?.product_id ? { brand: it.brand, id: it.product_id, label: it.label, price: it.sale_price, ref: it.ref } : null,
  );
  const [moveKind, setMoveKind] = useState<"count" | keyof typeof MOVE_KINDS>("entree");
  const [ok, setOk] = useState<string | null>(null);

  return (
    <>
      <PageHead kicker="Stocks & achats" title={it ? it.label : "Nouvel article"}>
        <Link className="pro-btn-line" to="/pro/admin/stocks">
          ← Inventaire
        </Link>
        {it?.slug ? (
          <a className="pro-btn-line" href={`/produit/${it.slug}`} rel="noreferrer" target="_blank">
            Voir sur le site
          </a>
        ) : null}
      </PageHead>
      <ReadOnlyNote show={!edit} />
      {ok ? <Notice tone="ok">{ok}</Notice> : null}
      <div className="pro-grid-2">
        <section className="pro-panel">
          <h2 className="pro-h2">Fiche de stock</h2>
          {save.error ? <Notice tone="error">{save.error}</Notice> : null}
          <form
            className="pro-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setOk(null);
              const v = formValues(e.currentTarget);
              const r = await save.act(() =>
                saveStockItemFn({
                  data: {
                    brand: v.brand,
                    id: it?.id ?? 0,
                    label: v.label,
                    location: v.location,
                    min_qty: numOrNull(v.min_qty) != null ? Math.round(numOrNull(v.min_qty) as number) : null,
                    notes: v.notes,
                    product_id: linked?.id ?? null,
                    qty: it ? undefined : Math.round(numOrNull(v.qty) ?? 0),
                    ref: v.ref,
                    sale_price: numOrNull(v.sale_price),
                    supplier_id: v.supplier_id ? Number(v.supplier_id) : null,
                    unit_cost: d.costs ? numOrNull(v.unit_cost) : (it?.unit_cost ?? null),
                  },
                }),
              );
              if (r) {
                setOk("Fiche enregistrée.");
                if (!it) await navigate({ params: { id: String(r.id) }, to: "/pro/admin/stocks/$id" });
              }
            }}
          >
            <fieldset className="ax-fieldset" disabled={!edit}>
              <div className="pro-field pro-field-wide">
                <span className="pro-label">Produit du catalogue</span>
                {linked ? (
                  <div className="ax-chip-value">
                    <span>
                      {linked.label} <span className="pro-muted">{[linked.brand, linked.ref].filter(Boolean).join(" · ")}</span>
                    </span>
                    {edit ? (
                      <button className="pro-btn-line" onClick={() => setLinked(null)} type="button">
                        Délier
                      </button>
                    ) : null}
                  </div>
                ) : edit ? (
                  <ArticlePicker
                    onPick={(a) => {
                      if (a.product_id) setLinked({ brand: a.brand, id: a.product_id, label: a.label, price: a.price, ref: a.ref });
                    }}
                    placeholder="Lier à un produit du site (facultatif)"
                  />
                ) : (
                  <span className="pro-muted">Article hors catalogue</span>
                )}
              </div>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Désignation</span>
                <input defaultValue={it?.label ?? ""} key={linked?.label} name="label" placeholder={linked?.label ?? "Ex. Suspension laiton 3 feux"} required={!linked} />
              </label>
              <label className="pro-field">
                <span className="pro-label">Référence</span>
                <input defaultValue={it?.ref ?? linked?.ref ?? ""} name="ref" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Marque</span>
                <input defaultValue={it?.brand ?? linked?.brand ?? ""} name="brand" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Emplacement</span>
                <input defaultValue={it?.location ?? ""} name="location" placeholder="Showroom, réserve, dépôt…" />
              </label>
              {!it ? (
                <label className="pro-field">
                  <span className="pro-label">Quantité en stock</span>
                  <input defaultValue="0" inputMode="numeric" name="qty" />
                </label>
              ) : null}
              <label className="pro-field">
                <span className="pro-label">Seuil d'alerte</span>
                <input defaultValue={it?.min_qty ?? ""} inputMode="numeric" name="min_qty" placeholder="Ex. 1" />
              </label>
              {d.costs ? (
                <label className="pro-field">
                  <span className="pro-label">Prix d'achat unitaire (MAD, frais inclus)</span>
                  <input defaultValue={it?.unit_cost ?? ""} inputMode="decimal" name="unit_cost" />
                </label>
              ) : null}
              <label className="pro-field">
                <span className="pro-label">Prix de vente TTC (MAD)</span>
                <input defaultValue={it?.sale_price ?? linked?.price ?? ""} inputMode="decimal" name="sale_price" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Fournisseur</span>
                <select defaultValue={it?.supplier_id ? String(it.supplier_id) : ""} name="supplier_id">
                  <option value="">—</option>
                  {d.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Notes</span>
                <textarea defaultValue={it?.notes ?? ""} name="notes" rows={2} />
              </label>
              {edit ? (
                <div className="pro-form-actions">
                  <button className="pro-btn" disabled={save.busy} type="submit">
                    {it ? "Enregistrer" : "Créer l'article"}
                  </button>
                  {it ? (
                    <button
                      className="pro-btn-line"
                      onClick={async () => {
                        if (!window.confirm("Supprimer cet article de l'inventaire ?")) return;
                        const r = await save.act(() => deleteStockItemFn({ data: { id: it.id } }), { refresh: false });
                        if (r) await navigate({ to: "/pro/admin/stocks" });
                      }}
                      type="button"
                    >
                      Supprimer
                    </button>
                  ) : null}
                </div>
              ) : null}
            </fieldset>
          </form>
        </section>

        {it ? (
          <div>
            <section className="pro-panel">
              <p className="ax-bigqty">
                <span className={it.qty <= 0 ? "ax-red" : it.min_qty != null && it.qty <= it.min_qty ? "ax-brass" : ""}>{it.qty}</span> pièce(s) en stock
              </p>
              {edit ? (
                <form
                  className="pro-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const v = formValues(form);
                    const qty = Math.round(numOrNull(v.qty) ?? 0);
                    const r = await move.act(() =>
                      stockMoveFn({ data: { count: moveKind === "count", itemId: it.id, kind: moveKind === "count" ? "inventaire" : moveKind, note: v.note, qty } }),
                    );
                    if (r) {
                      form.reset();
                      setOk(`Nouvelle quantité : ${r.qty}.`);
                    }
                  }}
                >
                  {move.error ? <Notice tone="error">{move.error}</Notice> : null}
                  <label className="pro-field">
                    <span className="pro-label">Opération</span>
                    <select onChange={(e) => setMoveKind(e.target.value as typeof moveKind)} value={moveKind}>
                      <option value="entree">Entrée de pièces</option>
                      <option value="sortie">Sortie (casse, prêt, exposition…)</option>
                      <option value="retour">Retour client</option>
                      <option value="ajustement">Correction (+ ou −)</option>
                      <option value="count">Inventaire : j'ai compté</option>
                    </select>
                  </label>
                  <label className="pro-field">
                    <span className="pro-label">{moveKind === "count" ? "Quantité comptée" : "Quantité"}</span>
                    <input inputMode="numeric" name="qty" required />
                  </label>
                  <label className="pro-field pro-field-wide">
                    <span className="pro-label">Motif</span>
                    <input name="note" placeholder="Ex. pièce exposée en vitrine" />
                  </label>
                  <div className="pro-form-actions">
                    <button className="pro-btn" disabled={move.busy} type="submit">
                      Valider
                    </button>
                  </div>
                </form>
              ) : null}
            </section>
            <section className="pro-panel">
              <h2 className="pro-h2">Historique</h2>
              {d.moves.length ? (
                <div className="pro-table-wrap" style={{ border: 0 }}>
                  <table className="pro-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Opération</th>
                        <th className="num">Mouvement</th>
                        <th className="num">Après</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.moves.map((m) => (
                        <tr key={m.id}>
                          <td>
                            {fmtDate(m.created_at, true)}
                            {m.author ? <div className="pro-muted pro-small">{m.author}</div> : null}
                          </td>
                          <td>
                            {MOVE_KINDS[m.kind as keyof typeof MOVE_KINDS] ?? m.kind}
                            {m.ref_type === "sale" && m.ref_id ? (
                              <div className="pro-small">
                                <Link params={{ id: String(m.ref_id) }} to="/pro/admin/ventes/$id">
                                  {m.note}
                                </Link>
                              </div>
                            ) : m.ref_type === "purchase" && m.ref_id ? (
                              <div className="pro-small">
                                <Link params={{ id: String(m.ref_id) }} to="/pro/admin/achats/$id">
                                  {m.note}
                                </Link>
                              </div>
                            ) : m.note ? (
                              <div className="pro-muted pro-small">{m.note}</div>
                            ) : null}
                            {m.unit_cost != null ? <div className="pro-muted pro-small">coût {money(m.unit_cost)}</div> : null}
                          </td>
                          <td className={`num ${m.delta < 0 ? "ax-red" : "ax-green"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
                          <td className="num">{m.qty_after ?? ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="pro-muted">Aucun mouvement.</p>
              )}
            </section>
          </div>
        ) : null}
      </div>
    </>
  );
}
