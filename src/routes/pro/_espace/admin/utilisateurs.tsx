import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Badge, fmtDate, formValues, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { cancelInviteFn, inviteStaffFn, resetStaffPasswordFn, staffListFn, updateStaffFn } from "@/lib/admin/staff.functions";
import { can, ROLE_HINT, ROLE_LABEL, STAFF_ROLES, type StaffRole } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/utilisateurs")({
  loader: () => staffListFn(),
  head: () => ({ meta: [{ title: "Utilisateurs · Administration | GLAM lighting" }] }),
  component: Team,
});

const AREAS: [string, string][] = [
  ["dashboard", "Dashboard"],
  ["catalogue", "Catalogue"],
  ["crm", "CRM"],
  ["devis", "Devis"],
  ["projets", "Projets"],
  ["stocks", "Stocks"],
  ["commandes", "Ventes"],
  ["finance", "Finance"],
  ["marketing", "Marketing"],
  ["users", "Équipe"],
  ["settings", "Paramètres"],
];

function Team() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "users", "edit");
  const { act, busy, error } = useAction();
  const [link, setLink] = useState<{ url: string; name: string; reset?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  return (
    <>
      <PageHead kicker="Utilisateurs" lead="Invitez vos vendeurs et la direction. Chacun crée son mot de passe à partir du lien d'invitation, valable 7 jours. Un mot de passe oublié ? Bouton « Nouveau mot de passe » sur la ligne de la personne." title="Équipe et accès" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="pro-grid-2">
        <div>
          <section className="pro-panel">
            <h2 className="pro-h2">Membres ({d.members.length})</h2>
            <ul className="pro-list">
              {d.members.map((m) => (
                <li key={m.id}>
                  <span className="pro-list-main">
                    <span className="pro-list-title">
                      {m.first_name} {m.last_name}
                      {m.id === d.me ? <span className="pro-muted"> (vous)</span> : null}
                    </span>
                    <span className="pro-list-meta">{m.email}</span>
                    <span className="pro-list-meta">{m.last_login_at ? `Dernière connexion ${fmtDate(m.last_login_at, true)}` : "Jamais connecté"}</span>
                  </span>
                  <span className="pro-head-actions">
                    {m.status !== "active" ? <Badge label="Suspendu" status="suspended" /> : null}
                    {edit && m.id !== d.me ? (
                      <>
                        <select
                          aria-label={`Accès de ${m.first_name}`}
                          onChange={(e) => act(() => updateStaffFn({ data: { role: e.target.value as StaffRole, userId: m.id } }))}
                          value={m.role}
                        >
                          {STAFF_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </option>
                          ))}
                        </select>
                        <button
                          className="pro-btn-line"
                          onClick={() =>
                            (m.status === "active" ? window.confirm(`Suspendre l'accès de ${m.first_name} ? Il sera déconnecté immédiatement.`) : true) &&
                            act(() => updateStaffFn({ data: { status: m.status === "active" ? "suspended" : "active", userId: m.id } }))
                          }
                          type="button"
                        >
                          {m.status === "active" ? "Suspendre" : "Réactiver"}
                        </button>
                        {m.status === "active" ? (
                          <button
                            className="pro-btn-line"
                            disabled={busy}
                            onClick={async () => {
                              const r = await act(() => resetStaffPasswordFn({ data: { userId: m.id } }), { refresh: false });
                              if (r) {
                                setCopied(false);
                                setLink({ name: r.name, reset: true, url: `${window.location.origin}${r.path}` });
                                window.scrollTo({ behavior: "smooth", top: 0 });
                              }
                            }}
                            type="button"
                          >
                            Nouveau mot de passe
                          </button>
                        ) : null}
                      </>
                    ) : (
                      <span className="pro-muted">{ROLE_LABEL[m.role as StaffRole] ?? m.role}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          {d.invites.length ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Invitations en attente</h2>
              <ul className="pro-list">
                {d.invites.map((i) => (
                  <li key={i.key}>
                    <span className="pro-list-main">
                      <span className="pro-list-title">
                        {i.first_name} {i.last_name}
                      </span>
                      <span className="pro-list-meta">
                        {i.email} · {ROLE_LABEL[i.role as StaffRole] ?? i.role} · expire le {fmtDate(i.expires_at)}
                      </span>
                    </span>
                    {edit ? (
                      <button className="pro-btn-line" onClick={() => act(() => cancelInviteFn({ data: { key: i.key } }))} type="button">
                        Annuler
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
        <div>
          {edit ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Inviter quelqu'un</h2>
              {link ? (
                <div className="ax-invite">
                  <Notice tone="ok">
                    {link.reset
                      ? `Lien prêt pour ${link.name} : en l'ouvrant, elle ou il choisit un nouveau mot de passe. Valable 48 heures, une seule fois. Envoyez-le maintenant (il ne sera plus affiché ensuite) :`
                      : `Invitation prête pour ${link.name}. Envoyez-lui ce lien (il ne sera plus affiché ensuite) :`}
                  </Notice>
                  <input onFocus={(e) => e.currentTarget.select()} readOnly value={link.url} />
                  <div className="pro-form-actions">
                    <button
                      className="pro-btn"
                      onClick={async () => {
                        await navigator.clipboard?.writeText(link.url);
                        setCopied(true);
                      }}
                      type="button"
                    >
                      {copied ? "Lien copié" : "Copier le lien"}
                    </button>
                    <a className="pro-btn-line" href={`https://wa.me/?text=${encodeURIComponent(link.reset ? `Bonjour ${link.name}, voici le lien pour choisir ton nouveau mot de passe GLAM lighting (valable 48 h) : ${link.url}` : `Bonjour ${link.name}, voici ton accès au back-office GLAM lighting : ${link.url}`)}`} rel="noreferrer" target="_blank">
                      Envoyer par WhatsApp
                    </a>
                    <button className="pro-btn-line" onClick={() => setLink(null)} type="button">
                      {link.reset ? "Fermer" : "Nouvelle invitation"}
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  className="pro-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const v = formValues(e.currentTarget);
                    const r = await act(() =>
                      inviteStaffFn({ data: { email: v.email ?? "", first_name: v.first_name ?? "", last_name: v.last_name ?? "", role: v.role as StaffRole } }),
                    );
                    if (r) {
                      setCopied(false);
                      setLink({ name: v.first_name ?? "", url: new URL(r.path, window.location.origin).href });
                    }
                  }}
                >
                  <label className="pro-field">
                    <span className="pro-label">Prénom</span>
                    <input name="first_name" required />
                  </label>
                  <label className="pro-field">
                    <span className="pro-label">Nom</span>
                    <input name="last_name" required />
                  </label>
                  <label className="pro-field pro-field-wide">
                    <span className="pro-label">E-mail (servira d'identifiant)</span>
                    <input name="email" required type="email" />
                  </label>
                  <fieldset className="pro-field pro-field-wide ax-roles">
                    <legend className="pro-label">Accès</legend>
                    {STAFF_ROLES.map((r) => (
                      <label className="ax-role" key={r}>
                        <input defaultChecked={r === "vendeur"} name="role" type="radio" value={r} />
                        <span>
                          <strong>{ROLE_LABEL[r]}</strong>
                          <small>{ROLE_HINT[r]}</small>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <div className="pro-form-actions">
                    <button className="pro-btn" disabled={busy} type="submit">
                      Créer l'invitation
                    </button>
                  </div>
                </form>
              )}
            </section>
          ) : null}
          <section className="pro-panel">
            <h2 className="pro-h2">Qui voit quoi</h2>
            <div className="pro-table-wrap" style={{ border: 0 }}>
              <table className="pro-table ax-matrix">
                <thead>
                  <tr>
                    <th>Rubrique</th>
                    {STAFF_ROLES.map((r) => (
                      <th key={r}>{ROLE_LABEL[r].split(" (")[0]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {AREAS.map(([a, label]) => (
                    <tr key={a}>
                      <td>{label}</td>
                      {STAFF_ROLES.map((r) => (
                        <td key={r}>{can(r, a as never, "edit") ? "Modifie" : can(r, a as never) ? "Consulte" : "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="pro-small pro-muted">Les vendeurs ne voient jamais les prix d'achat ni les marges.</p>
          </section>
        </div>
      </div>
    </>
  );
}
