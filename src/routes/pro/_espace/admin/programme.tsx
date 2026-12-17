import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Badge, fmtDate, formValues, Notice, numOrNull, PageHead, useAction } from "@/components/glam/pro-ui";
import { programFn, saveOfferFn, saveTierFn } from "@/lib/pro/admin.functions";

export const Route = createFileRoute("/pro/_espace/admin/programme")({
  loader: () => programFn(),
  head: () => ({ meta: [{ title: "Programme partenaires · Administration | GLAM lighting" }] }),
  component: Program,
});

type TierSlug = "partner" | "premium" | "signature";

function Program() {
  const d = Route.useLoaderData();
  const [msg, setMsg] = useState<string | null>(null);
  const { act, busy, error } = useAction();
  return (
    <>
      <PageHead
        kicker="Administration"
        lead="Les conditions de chaque niveau ne sont visibles que par les clients de ce niveau. Une remise ou des conditions saisies sur la fiche d'un client remplacent celles de son niveau."
        title="Programme partenaires"
      />
      {msg ? <Notice tone="ok">{msg}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="pro-grid-3">
        {d.tiers.map((t) => (
          <section className="pro-panel" key={t.slug} style={{ marginTop: 0 }}>
            <p className="pro-kicker">{d.counts[t.slug] ?? 0} client(s)</p>
            <h2 className="pro-h2">{t.name}</h2>
            <form
              className="pro-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const v = formValues(e.currentTarget);
                const r = await act(() => saveTierFn({ data: { discount_pct: numOrNull(v.discount), payment_terms: v.payment, perks: v.perks, slug: t.slug as TierSlug } }));
                if (r) setMsg(`${t.name} enregistré.`);
              }}
              style={{ gridTemplateColumns: "1fr" }}
            >
              <label className="pro-field">
                <span className="pro-label">Remise sur prix publics (%)</span>
                <input defaultValue={t.discount_pct ?? ""} inputMode="decimal" name="discount" placeholder="Aucune" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Conditions de paiement</span>
                <input defaultValue={t.payment_terms ?? ""} name="payment" placeholder="Ex. 50 % à la commande, solde à la livraison" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Avantages et services</span>
                <textarea defaultValue={t.perks ?? ""} name="perks" placeholder="Accès anticipé aux nouveautés, étude d'éclairage offerte…" />
                <span className="pro-hint">Visibles par tous les partenaires, sans les taux.</span>
              </label>
              <div className="pro-form-actions">
                <button className="pro-btn" disabled={busy} type="submit">
                  Enregistrer
                </button>
              </div>
            </form>
          </section>
        ))}
      </div>

      <section className="pro-section">
        <h2 className="pro-h2">Offres spéciales</h2>
        <div className="pro-grid-2">
          <section className="pro-panel" style={{ marginTop: 0 }}>
            <h3 className="pro-h3">Nouvelle offre</h3>
            <form
              className="pro-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const formEl = e.currentTarget;
                const v = formValues(formEl);
                const r = await act(() => saveOfferFn({ data: { active: true, body: v.body, ends_at: v.ends_at, min_tier: v.min_tier as TierSlug, title: v.title ?? "" } }));
                if (r) formEl.reset();
              }}
            >
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Titre</span>
                <input name="title" required />
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Détail</span>
                <textarea name="body" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Réservée à partir de</span>
                <select name="min_tier">
                  {d.tiers.map((t) => (
                    <option key={t.slug} value={t.slug}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Jusqu'au</span>
                <input name="ends_at" type="date" />
              </label>
              <div className="pro-form-actions">
                <button className="pro-btn" disabled={busy} type="submit">
                  Publier l'offre
                </button>
              </div>
            </form>
          </section>
          <section className="pro-panel" style={{ marginTop: 0 }}>
            {d.offers.length ? (
              <ul className="pro-list">
                {d.offers.map((o) => (
                  <li key={o.id}>
                    <span className="pro-list-main">
                      <span className="pro-list-title">{o.title}</span>
                      <span className="pro-list-meta">
                        {d.tiers.find((t) => t.slug === o.min_tier)?.name} et plus{o.ends_at ? ` · jusqu'au ${fmtDate(o.ends_at)}` : ""}
                      </span>
                    </span>
                    <span className="pro-head-actions">
                      {o.active ? <Badge label="En ligne" status="active" /> : <Badge label="Masquée" status="suspended" />}
                      <button
                        className="pro-link"
                        onClick={() => act(() => saveOfferFn({ data: { active: !o.active, body: o.body ?? undefined, ends_at: o.ends_at ?? undefined, id: o.id, min_tier: o.min_tier as TierSlug, title: o.title } }))}
                        type="button"
                      >
                        {o.active ? "Masquer" : "Remettre en ligne"}
                      </button>
                      <button
                        className="pro-link pro-link-danger"
                        onClick={() => window.confirm("Supprimer cette offre ?") && act(() => saveOfferFn({ data: { active: false, delete: true, id: o.id, min_tier: "partner", title: o.title } }))}
                        type="button"
                      >
                        Supprimer
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-muted" style={{ margin: 0 }}>Aucune offre.</p>
            )}
          </section>
        </div>
      </section>
    </>
  );
}
