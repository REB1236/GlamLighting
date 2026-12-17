import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { Badge, fmtDate, fmtMoney, formValues, Notice, numOrNull, PageHead, useAction } from "@/components/glam/pro-ui";
import { adminCompanyFn, resetPasswordFn, setUserStatusFn, updateCompanyFn } from "@/lib/pro/admin.functions";
import { ORDER_STATUS, QUOTE_STATUS, SERVICE_KINDS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/admin/comptes/$id")({
  loader: ({ params }) => adminCompanyFn({ data: { id: Number(params.id) } }),
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.company.name ?? "Compte"} · Administration | GLAM lighting` }] }),
  component: Company,
});

const USER_STATUS: Record<string, string> = { active: "Actif", pending: "À valider", rejected: "Refusé", suspended: "Suspendu" };

function Company() {
  const d = Route.useLoaderData();
  const c = d.company;
  const [msg, setMsg] = useState<string | null>(null);
  const { act, busy, error } = useAction();
  const s = (v: unknown) => (v == null ? "" : String(v));

  return (
    <>
      <PageHead kicker={`${s(c.activity)} · ${s(c.city)}`} lead={`Inscrit le ${fmtDate(s(c.created_at))}${c.ice ? ` · ICE ${s(c.ice)}` : ""}`} title={c.name}>
        <Link className="pro-btn-ghost" to="/pro/admin/comptes">
          Tous les comptes
        </Link>
      </PageHead>
      {msg ? <Notice tone="ok">{msg}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className="pro-grid-2">
        <div>
          <section className="pro-panel">
            <h2 className="pro-h2">Utilisateurs</h2>
            <ul className="pro-list">
              {d.users.map((u) => (
                <li key={u.id} style={{ alignItems: "flex-start" }}>
                  <span className="pro-list-main">
                    <span className="pro-list-title">
                      {u.first_name} {u.last_name}
                    </span>
                    <span className="pro-list-meta">{u.job_title}</span>
                    <span className="pro-list-meta">
                      <a href={`mailto:${u.email}`}>{u.email}</a>
                      {u.phone ? (
                        <>
                          {" · "}
                          <a href={`tel:${u.phone.replace(/\s/g, "")}`}>{u.phone}</a>
                        </>
                      ) : null}
                    </span>
                    <span className="pro-list-meta">
                      Inscrit le {fmtDate(u.created_at)}
                      {u.last_login_at ? ` · dernière connexion le ${fmtDate(u.last_login_at)}` : ""}
                    </span>
                  </span>
                  <span className="pro-head-actions" style={{ alignItems: "center" }}>
                    <Badge label={USER_STATUS[u.status] ?? u.status} status={u.status} />
                    {u.status !== "active" ? (
                      <button className="pro-btn" disabled={busy} onClick={() => act(() => setUserStatusFn({ data: { status: "active", userId: u.id } }))} type="button">
                        Valider
                      </button>
                    ) : null}
                    {u.status === "pending" ? (
                      <button className="pro-btn-line" disabled={busy} onClick={() => act(() => setUserStatusFn({ data: { status: "rejected", userId: u.id } }))} type="button">
                        Refuser
                      </button>
                    ) : null}
                    {u.status === "active" ? (
                      <button className="pro-btn-line" disabled={busy} onClick={() => window.confirm("Suspendre ce compte ?") && act(() => setUserStatusFn({ data: { status: "suspended", userId: u.id } }))} type="button">
                        Suspendre
                      </button>
                    ) : null}
                    <button
                      className="pro-link"
                      disabled={busy}
                      onClick={async () => {
                        if (!window.confirm("Générer un mot de passe provisoire ? L'ancien ne fonctionnera plus.")) return;
                        const r = await act(() => resetPasswordFn({ data: { userId: u.id } }), { refresh: false });
                        if (r) setMsg(`Mot de passe provisoire pour ${u.email} : ${r.temp} (à transmettre par téléphone ; affiché une seule fois).`);
                      }}
                      type="button"
                    >
                      Mot de passe provisoire
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {c.description ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Présentation</h2>
              <p style={{ margin: 0, whiteSpace: "pre-line" }}>{s(c.description)}</p>
              <p className="pro-list-meta">
                {[c.address, c.city, c.country].filter(Boolean).join(", ")}
                {c.website ? (
                  <>
                    {" · "}
                    <a href={s(c.website).startsWith("http") ? s(c.website) : `https://${s(c.website)}`} rel="noreferrer" target="_blank">
                      {s(c.website)}
                    </a>
                  </>
                ) : null}
              </p>
            </section>
          ) : null}

          <section className="pro-panel">
            <h2 className="pro-h2">Projets</h2>
            {d.projects.length ? (
              <ul className="pro-list">
                {d.projects.map((p) => (
                  <li key={p.id}>
                    <span className="pro-list-main">
                      <Link params={{ id: String(p.id) }} to="/pro/admin/projets/$id">
                        {p.name}
                      </Link>
                      <span className="pro-list-meta">
                        {[p.client, p.location].filter(Boolean).join(" · ")} · {p.items} luminaire(s)
                      </span>
                    </span>
                    <span className="pro-list-meta">{fmtDate(p.updated_at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-muted" style={{ margin: 0 }}>Aucun projet.</p>
            )}
          </section>

          <section className="pro-panel">
            <h2 className="pro-h2">Devis et commandes</h2>
            <ul className="pro-list">
              {d.quotes.map((q) => (
                <li key={`q${q.id}`}>
                  <Link params={{ id: String(q.id) }} to="/pro/admin/devis/$id">
                    {q.number}
                  </Link>
                  <span className="pro-list-meta">{q.total_ht != null ? fmtMoney(q.total_ht) : ""}</span>
                  <Badge label={QUOTE_STATUS[q.status] ?? q.status} status={q.status} />
                </li>
              ))}
              {d.orders.map((o) => (
                <li key={`o${o.id}`}>
                  <a href={`/pro/admin/commandes#c${o.id}`}>{o.number}</a>
                  <span className="pro-list-meta">{o.total_ht != null ? fmtMoney(o.total_ht) : ""}</span>
                  <Badge label={ORDER_STATUS[o.status] ?? o.status} status={o.status} />
                </li>
              ))}
              {d.requests.map((r) => (
                <li key={`r${r.id}`}>
                  <a href={`/pro/admin/demandes#d${r.id}`}>{SERVICE_KINDS[r.kind as keyof typeof SERVICE_KINDS] ?? r.kind}</a>
                  <span className="pro-list-meta">{fmtDate(r.created_at)}</span>
                </li>
              ))}
            </ul>
            {!d.quotes.length && !d.orders.length && !d.requests.length ? <p className="pro-muted" style={{ margin: 0 }}>Aucune activité commerciale.</p> : null}
          </section>
        </div>

        <aside>
          <section className="pro-panel">
            <h2 className="pro-h2">Conditions commerciales</h2>
            <form
              className="pro-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const v = formValues(e.currentTarget);
                const r = await act(() =>
                  updateCompanyFn({
                    data: {
                      admin_notes: v.admin_notes,
                      advisor_id: v.advisor_id ? Number(v.advisor_id) : null,
                      discount_pct: numOrNull(v.discount_pct),
                      id: c.id,
                      payment_terms: v.payment_terms,
                      terms_note: v.terms_note,
                      tier: (v.tier ?? "partner") as "partner" | "premium" | "signature",
                    },
                  }),
                );
                if (r) setMsg("Conditions enregistrées.");
              }}
              style={{ gridTemplateColumns: "1fr" }}
            >
              <label className="pro-field">
                <span className="pro-label">Niveau de partenariat</span>
                <select defaultValue={s(c.tier)} name="tier">
                  {d.tiers.map((t) => (
                    <option key={t.slug} value={t.slug}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Conseiller commercial</span>
                <select defaultValue={s(c.advisor_id)} name="advisor_id">
                  <option value="">Aucun</option>
                  {d.advisors.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                {!d.advisors.length ? (
                  <span className="pro-hint">
                    <Link className="pro-link" to="/pro/admin/conseillers">Créez d'abord un conseiller</Link>
                  </span>
                ) : null}
              </label>
              <label className="pro-field">
                <span className="pro-label">Remise personnalisée (%)</span>
                <input defaultValue={s(c.discount_pct)} inputMode="decimal" name="discount_pct" placeholder="Vide : remise du niveau" />
                <span className="pro-hint">S'applique aux prix publics et aux prix pro du catalogue de ce client.</span>
              </label>
              <label className="pro-field">
                <span className="pro-label">Conditions de paiement</span>
                <input defaultValue={s(c.payment_terms)} name="payment_terms" placeholder="Vide : conditions du niveau" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Note visible par le client</span>
                <textarea defaultValue={s(c.terms_note)} name="terms_note" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Notes internes</span>
                <textarea defaultValue={s(c.admin_notes)} name="admin_notes" placeholder="Jamais visibles par le client" />
              </label>
              <div className="pro-form-actions">
                <button className="pro-btn" disabled={busy} type="submit">
                  Enregistrer
                </button>
              </div>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
