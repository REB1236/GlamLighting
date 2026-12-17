import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useRef, useState } from "react";

import { Badge, fmtDate, fmtMoney, fmtSize, Notice, numOrNull, PageHead, useAction } from "@/components/glam/pro-ui";
import { adminQuoteFn, createOrderFn, saveQuoteFn } from "@/lib/pro/admin.functions";
import { QUOTE_STATUS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/admin/devis/$id")({
  loader: ({ params }) => adminQuoteFn({ data: { id: Number(params.id) } }),
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.quote.number ?? "Devis"} · Administration | GLAM lighting` }] }),
  component: EditQuote,
});

type Line = { id: number; qty: number; unit_price: number | null; discount_pct: number | null; availability: string | null };

function EditQuote() {
  const d = Route.useLoaderData();
  const q = d.quote;
  const router = useRouter();
  const s = (v: unknown) => (v == null ? "" : String(v));
  const defaultDiscount = (q.company_discount ?? q.tier_discount ?? null) as number | null;
  const [lines, setLines] = useState<Line[]>(
    d.lines.map((l) => ({
      availability: l.availability ?? l.suggestedAvailability,
      discount_pct: l.discount_pct ?? (l.unit_price == null ? defaultDiscount : null),
      id: l.id,
      qty: l.qty,
      unit_price: l.unit_price ?? l.proPrice ?? l.publicPrice,
    })),
  );
  const [msg, setMsg] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const { act, busy, error } = useAction();
  const total = lines.reduce((t, l) => t + (l.unit_price ?? 0) * (1 - (l.discount_pct ?? 0) / 100) * l.qty, 0);
  const set = (id: number, patch: Partial<Line>) => setLines((cur) => cur.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  async function save(send: boolean, status?: "en_etude" | "refuse" | "annule") {
    const f = form.current;
    if (!f) return;
    const fd = new FormData(f);
    const r = await act(() =>
      saveQuoteFn({
        data: {
          admin_message: String(fd.get("admin_message") ?? ""),
          delivery_estimate: String(fd.get("delivery_estimate") ?? ""),
          id: q.id,
          lines: lines.map((l) => ({ availability: l.availability ?? undefined, discount_pct: l.discount_pct, id: l.id, qty: l.qty, unit_price: l.unit_price })),
          send,
          status,
          valid_until: String(fd.get("valid_until") ?? ""),
        },
      }),
    );
    if (r) setMsg(send ? "Devis envoyé au client." : "Enregistré.");
  }

  return (
    <>
      <PageHead
        kicker={`${s(q.company)} · ${s(q.tier_name)}`}
        lead={`${s(q.requester)} · ${s(q.email)}${q.phone ? ` · ${s(q.phone)}` : ""} · reçu le ${fmtDate(s(q.created_at))}${q.project ? ` · projet ${s(q.project)}` : ""}`}
        title={q.number}
      >
        <Badge label={QUOTE_STATUS[q.status] ?? q.status} status={q.status} />
        <Link className="pro-btn-ghost" params={{ id: String(q.company_id) }} to="/pro/admin/comptes/$id">
          Fiche client
        </Link>
      </PageHead>
      {msg ? <Notice tone="ok">{msg}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {q.message ? (
        <Notice>
          <strong style={{ fontWeight: 500 }}>Message du client :</strong> {s(q.message)}
        </Notice>
      ) : null}
      <p className="pro-small pro-muted">
        Prix proposés par défaut : prix pro s'il est renseigné, sinon prix public. Remise du client : {defaultDiscount ? `${defaultDiscount} %` : "aucune"}.
      </p>
      <div className="pro-table-wrap">
        <table className="pro-table">
          <thead>
            <tr>
              <th>Article</th>
              <th className="num">Qté</th>
              <th className="num">Prix unit. HT</th>
              <th className="num">Remise %</th>
              <th>Disponibilité</th>
              <th className="num">Total HT</th>
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l) => {
              const cur = lines.find((x) => x.id === l.id) as Line;
              return (
                <tr key={l.id}>
                  <td>
                    <span className="pro-rowlink">
                      <span className="pro-thumb">{l.img ? <img alt="" src={l.img} /> : null}</span>
                      <span>
                        {l.slug ? <a href={`/pro/catalogue/${l.slug}`}>{l.label}</a> : l.label}
                        <span className="pro-list-meta">{[l.ref && `réf. ${l.ref}`, l.space, l.variant, l.comment].filter(Boolean).join(" · ")}</span>
                        <span className="pro-list-meta">
                          Public {l.publicPrice != null ? fmtMoney(l.publicPrice) : "—"} · Pro {l.proPrice != null ? fmtMoney(l.proPrice) : "—"} · Stock {l.stock}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="num">
                    <input min={1} onChange={(e) => set(l.id, { qty: Math.max(1, Number(e.target.value) || 1) })} style={{ width: "4.5rem" }} type="number" value={cur.qty} />
                  </td>
                  <td className="num">
                    <input
                      inputMode="decimal"
                      onChange={(e) => set(l.id, { unit_price: numOrNull(e.target.value) })}
                      placeholder="—"
                      style={{ width: "8rem" }}
                      value={cur.unit_price ?? ""}
                    />
                  </td>
                  <td className="num">
                    <input inputMode="decimal" onChange={(e) => set(l.id, { discount_pct: numOrNull(e.target.value) })} style={{ width: "4.5rem" }} value={cur.discount_pct ?? ""} />
                  </td>
                  <td>
                    <input onChange={(e) => set(l.id, { availability: e.target.value })} style={{ minWidth: "10rem" }} value={cur.availability ?? ""} />
                  </td>
                  <td className="num">{cur.unit_price != null ? fmtMoney(cur.unit_price * (1 - (cur.discount_pct ?? 0) / 100) * cur.qty) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5} style={{ textAlign: "right" }}>
                Total HT
              </td>
              <td className="num">
                <strong style={{ fontWeight: 500 }}>{fmtMoney(total)}</strong>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="pro-grid-2 pro-section">
        <form className="pro-panel pro-form" ref={form}>
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Message au client</span>
            <textarea defaultValue={s(q.admin_message)} name="admin_message" placeholder="Conditions du projet, variantes proposées, acompte…" />
          </label>
          <label className="pro-field">
            <span className="pro-label">Valable jusqu'au</span>
            <input defaultValue={s(q.valid_until)} name="valid_until" type="date" />
          </label>
          <label className="pro-field">
            <span className="pro-label">Délai estimatif</span>
            <input defaultValue={s(q.delivery_estimate)} name="delivery_estimate" placeholder="Ex. 6 à 8 semaines" />
          </label>
          <div className="pro-form-actions">
            <button className="pro-btn" disabled={busy} onClick={() => save(true)} type="button">
              Envoyer le devis au client
            </button>
            <button className="pro-btn-ghost" disabled={busy} onClick={() => save(false)} type="button">
              Enregistrer
            </button>
            <button className="pro-link pro-link-danger" disabled={busy} onClick={() => window.confirm("Annuler ce devis ?") && save(false, "annule")} type="button">
              Annuler le devis
            </button>
          </div>
        </form>
        <aside>
          <section className="pro-panel">
            <h2 className="pro-h2">Devis signé et pièces jointes</h2>
            {d.files.length ? (
              <ul className="pro-list" style={{ marginBottom: "1rem" }}>
                {d.files.map((f) => (
                  <li key={f.id}>
                    <a href={`/pro/api/fichier/${f.id}`} rel="noreferrer" target="_blank">
                      {f.filename}
                    </a>
                    <span className="pro-list-meta">{fmtSize(f.size)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="pro-drop">
              <span>PDF du devis officiel, plans d'implantation… Visibles par le client.</span>
              <label className="pro-file-btn">
                Joindre un fichier
              <input
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const fd = new FormData();
                  fd.set("file", file);
                  fd.set("purpose", "quote");
                  fd.set("quoteId", String(q.id));
                  const r = await fetch("/pro/api/upload", { body: fd, method: "POST" });
                  if (!r.ok) setMsg(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Envoi impossible");
                  e.target.value = "";
                  await router.invalidate();
                }}
                type="file"
              />
              </label>
            </div>
          </section>
          <section className="pro-panel">
            <h2 className="pro-h2">Commande</h2>
            {d.order ? (
              <p style={{ margin: 0 }}>
                Commande <a href={`/pro/admin/commandes#c${d.order.id}`}>{d.order.number}</a> créée.
              </p>
            ) : (
              <form
                className="pro-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const r = await act(() => createOrderFn({ data: { delivery_address: String(fd.get("addr") ?? ""), eta: String(fd.get("eta") ?? ""), quoteId: q.id } }));
                  if (r) await router.navigate({ hash: `c${r.id}`, to: "/pro/admin/commandes" });
                }}
                style={{ gridTemplateColumns: "1fr" }}
              >
                <p className="pro-small pro-muted" style={{ margin: 0 }}>
                  Quand le client a accepté (ou signé hors ligne), créez la commande. Il est notifié.
                </p>
                <label className="pro-field">
                  <span className="pro-label">Livraison estimée</span>
                  <input name="eta" placeholder="Ex. semaine du 12 janvier" />
                </label>
                <label className="pro-field">
                  <span className="pro-label">Adresse de livraison</span>
                  <input name="addr" />
                </label>
                <div className="pro-form-actions">
                  <button className="pro-btn" disabled={busy || q.status === "annule"} type="submit">
                    Créer la commande
                  </button>
                </div>
              </form>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
