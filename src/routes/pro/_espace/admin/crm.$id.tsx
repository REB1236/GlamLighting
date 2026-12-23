import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { mad, Options, ReadOnlyNote } from "@/components/glam/admin-ui";
import { CompanyBlock } from "@/components/glam/company-block";
import { ScorePanel } from "@/components/glam/score-ui";
import { setDirectionFn } from "@/lib/admin/direction.functions";
import { setInternalFn } from "@/lib/admin/score.functions";
import { Badge, fmtDate, formValues, Notice, PageHead, useAction, whatsappLink } from "@/components/glam/pro-ui";
import { addContactNoteFn, contactFn, contactName, deleteContactFn, saveContactFn, setNoteDoneFn } from "@/lib/admin/crm.functions";
import { CONTACT_KINDS, CONTACT_SOURCES, CONTACT_STATUS, NOTE_KINDS, SALE_STATUS } from "@/lib/admin/options";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/crm/$id")({
  loader: ({ params }) => contactFn({ data: { id: params.id === "nouveau" ? 0 : Number(params.id) || 0 } }),
  head: () => ({ meta: [{ title: "Contact · CRM | GLAM lighting" }] }),
  component: ContactPage,
});

function ContactPage() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "crm", "edit");
  const navigate = useNavigate();
  const { act, busy, error } = useAction();
  const note = useAction();
  const [saved, setSaved] = useState(false);
  const c = d.contact;
  const wa = c?.phone ? whatsappLink(c.phone.replace(/^0/, "212")) : null;

  return (
    <>
      <PageHead kicker="CRM & clients" title={c ? contactName(c) : "Nouveau contact"}>
        <Link className="pro-btn-line" to="/pro/admin/crm">
          ← Tous les contacts
        </Link>
        {c && edit ? (
          <Link className="pro-btn-line" params={{ id: "nouveau" }} search={{ contact: c.id }} to="/pro/admin/ventes/$id">
            Nouvelle vente
          </Link>
        ) : null}
      </PageHead>
      {c?.merged_into ? (
        <Notice tone="error">
          Cette fiche est un doublon, fusionné dans une autre fiche.{" "}
          <Link params={{ id: String(c.merged_into) }} to="/pro/admin/crm/$id">
            Ouvrir la fiche principale
          </Link>
          . La fusion peut être annulée depuis CRM, onglet Doublons.
        </Notice>
      ) : null}
      {c?.direction_only ? (
        <Notice tone="error">Client stratégique mis de côté : il reste client, mais il n'apparaît dans aucune liste d'appels. Ne le démarchez pas.</Notice>
      ) : null}
      <ReadOnlyNote show={!edit} />
      {c && me.user.role === "admin" ? <DirectionBox id={c.id} internal={Boolean(c.internal)} on={Boolean(c.strategic)} /> : null}
      <div className="pro-grid-2">
        <section className="pro-panel">
          {c && (!c.direction_only || me.user.role === "admin") ? (
            <p className="ax-contact-actions">
              {c.phone ? <a href={`tel:${c.phone.replace(/\s/g, "")}`}>Appeler</a> : null}
              {wa ? (
                <a href={wa} rel="noreferrer" target="_blank">
                  WhatsApp
                </a>
              ) : null}
              {c.email ? <a href={`mailto:${c.email}`}>E-mail</a> : null}
            </p>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          {saved ? <Notice tone="ok">Enregistré.</Notice> : null}
          <form
            className="pro-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setSaved(false);
              const v = formValues(e.currentTarget);
              const r = await act(() =>
                saveContactFn({
                  data: {
                    campaign_id: v.campaign_id ? Number(v.campaign_id) : null,
                    city: v.city,
                    company: v.company,
                    email: v.email,
                    first_name: v.first_name,
                    id: c?.id ?? 0,
                    kind: v.kind as keyof typeof CONTACT_KINDS,
                    last_name: v.last_name,
                    notes: v.notes,
                    owner_id: v.owner_id ? Number(v.owner_id) : null,
                    phone: v.phone,
                    source: (v.source || null) as keyof typeof CONTACT_SOURCES | null,
                    status: v.status as keyof typeof CONTACT_STATUS,
                    tags: v.tags,
                  },
                }),
              );
              if (r) {
                setSaved(true);
                if (!c) await navigate({ params: { id: String(r.id) }, to: "/pro/admin/crm/$id" });
              }
            }}
          >
            <fieldset className="ax-fieldset" disabled={!edit}>
              <label className="pro-field">
                <span className="pro-label">Prénom</span>
                <input autoComplete="off" defaultValue={c?.first_name ?? ""} name="first_name" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Nom</span>
                <input autoComplete="off" defaultValue={c?.last_name ?? ""} name="last_name" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Société / cabinet</span>
                <input defaultValue={c?.company ?? ""} name="company" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Type</span>
                <select defaultValue={c?.kind ?? "particulier"} name="kind">
                  <Options options={CONTACT_KINDS} />
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Téléphone</span>
                <input defaultValue={c?.phone ?? ""} inputMode="tel" name="phone" placeholder="06…" />
              </label>
              <label className="pro-field">
                <span className="pro-label">E-mail</span>
                <input defaultValue={c?.email ?? ""} name="email" type="email" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Ville</span>
                <input defaultValue={c?.city ?? ""} name="city" placeholder="Rabat" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Statut</span>
                <select defaultValue={c?.status ?? "prospect"} name="status">
                  <Options options={CONTACT_STATUS} />
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Comment il nous a connus</span>
                <select defaultValue={c?.source ?? ""} name="source">
                  <Options empty="—" options={CONTACT_SOURCES} />
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Campagne</span>
                <select defaultValue={c?.campaign_id ? String(c.campaign_id) : ""} name="campaign_id">
                  <option value="">—</option>
                  {d.campaigns.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Suivi par</span>
                <select defaultValue={c?.owner_id ? String(c.owner_id) : String(d.me)} name="owner_id">
                  <option value="">—</option>
                  {d.team.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Mots-clés</span>
                <input defaultValue={c?.tags ?? ""} name="tags" placeholder="villa, lustre, Souissi…" />
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Notes</span>
                <textarea defaultValue={c?.notes ?? ""} name="notes" rows={4} />
              </label>
              {edit ? (
                <div className="pro-form-actions">
                  <button className="pro-btn" disabled={busy} type="submit">
                    {c ? "Enregistrer" : "Créer le contact"}
                  </button>
                  {c && me.user.role === "admin" ? (
                    <button
                      className="pro-btn-line"
                      onClick={async () => {
                        if (!window.confirm("Supprimer ce contact et son historique ? Ses ventes restent enregistrées.")) return;
                        const r = await act(() => deleteContactFn({ data: { id: c.id } }), { refresh: false });
                        if (r) await navigate({ to: "/pro/admin/crm" });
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

        {c ? (
          <div>
            <section className="pro-panel">
              <h2 className="pro-h2">Échanges et relances</h2>
              {edit ? (
                <form
                  className="pro-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const v = formValues(form);
                    const r = await note.act(() =>
                      addContactNoteFn({ data: { body: v.body ?? "", contactId: c.id, due_at: v.due_at || null, kind: v.kind as keyof typeof NOTE_KINDS } }),
                    );
                    if (r) form.reset();
                  }}
                >
                  {note.error ? <Notice tone="error">{note.error}</Notice> : null}
                  <label className="pro-field">
                    <span className="pro-label">Type</span>
                    <select name="kind">
                      <Options options={NOTE_KINDS} />
                    </select>
                  </label>
                  <label className="pro-field">
                    <span className="pro-label">Relancer le (facultatif)</span>
                    <input name="due_at" type="date" />
                  </label>
                  <label className="pro-field pro-field-wide">
                    <span className="pro-label">Ce qui s'est dit, ce qu'il faut faire</span>
                    <textarea name="body" placeholder="Ex. Intéressé par la suspension Masiero Ola pour son salon, rappeler avec le prix." required rows={3} />
                  </label>
                  <div className="pro-form-actions">
                    <button className="pro-btn" disabled={note.busy} type="submit">
                      Ajouter
                    </button>
                  </div>
                </form>
              ) : null}
              {d.notes.length ? (
                <ul className="ax-timeline">
                  {d.notes.map((n) => (
                    <li className={n.due_at && !n.done ? "ax-todo" : ""} key={n.id}>
                      <p className="ax-timeline-meta">
                        {NOTE_KINDS[n.kind as keyof typeof NOTE_KINDS] ?? n.kind} · {fmtDate(n.created_at, true)}
                        {n.author ? ` · ${n.author}` : ""}
                      </p>
                      <p>{n.body}</p>
                      {n.due_at ? (
                        <label className="pro-check">
                          <input
                            checked={Boolean(n.done)}
                            disabled={!edit}
                            onChange={(e) => note.act(() => setNoteDoneFn({ data: { done: e.target.checked, id: n.id } }))}
                            type="checkbox"
                          />
                          <span className={!n.done && n.due_at < new Date().toISOString().slice(0, 10) ? "ax-red" : ""}>
                            Relance du {fmtDate(n.due_at)} {n.done ? "faite" : ""}
                          </span>
                        </label>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="pro-muted">Aucun échange noté.</p>
              )}
            </section>
            {d.score ? <ScorePanel score={d.score} /> : null}
            <CompanyBlock
              contactId={c.id}
              edit={edit}
              links={d.links}
              ownTotal={d.sales.filter((s) => s.status !== "annulee" && s.status !== "transfert").reduce((t, s) => t + s.total_ttc, 0)}
            />
            <section className="pro-panel">
              <h2 className="pro-h2">Achats</h2>
              {d.sales.length ? (
                <ul className="pro-list">
                  {d.sales.map((s) => (
                    <li key={s.id}>
                      <span className="pro-list-main">
                        <Link params={{ id: String(s.id) }} to="/pro/admin/ventes/$id">
                          {s.number}
                        </Link>
                        <span className="pro-list-meta">{fmtDate(s.sold_at)}</span>
                      </span>
                      <span className="pro-list-meta">
                        {mad(s.total_ttc)} <Badge label={SALE_STATUS[s.status as keyof typeof SALE_STATUS] ?? s.status} status={s.status === "payee" ? "active" : s.status === "annulee" ? "annulee" : "pending"} />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="pro-muted">Aucun achat enregistré.</p>
              )}
            </section>
          </div>
        ) : null}
      </div>
    </>
  );
}

function DirectionBox({ id, internal, on }: { id: number; internal: boolean; on: boolean }) {
  const { act, busy, error } = useAction();
  return (
    <div style={{ marginBottom: "1rem" }}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <label>
        <input checked={on} disabled={busy} onChange={(e) => void act(() => setDirectionFn({ data: { ids: [id], on: e.target.checked } }))} type="checkbox" /> Client
        stratégique ou sensible
      </label>{" "}
      {on ? <Link to="/pro/admin/prospection/strategiques">Voir et activer</Link> : null}
      <br />
      <label>
        <input checked={internal} disabled={busy} onChange={(e) => void act(() => setInternalFn({ data: { id, on: e.target.checked } }))} type="checkbox" /> Client interne
        (nos sociétés, famille) : pas de score, pas de liste d'appels
      </label>
    </div>
  );
}
