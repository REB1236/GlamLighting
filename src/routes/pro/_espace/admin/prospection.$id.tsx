import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { Badge, fmtDate, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { kindLabel, outcomeLabel, prospectName, stageLabel, telLink, waLink } from "@/components/glam/prospection-ui";
import { logCallFn, prospectFn, prospectionQueueFn, saveProspectFn, sendFollowupFn } from "@/lib/admin/prospection.functions";
import { CALL_OUTCOMES, CHANNELS, PROSPECT_STAGES } from "@/lib/admin/prospection-options";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/prospection/$id")({
  loader: ({ params }) => prospectFn({ data: { id: Number(params.id) || 0 } }),
  head: () => ({ meta: [{ title: "Fiche d'appel · Prospection | GLAM lighting" }] }),
  component: CallCard,
});

type Outcome = keyof typeof CALL_OUTCOMES;

function plusDays(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function CallCard() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "crm", "edit");
  const navigate = useNavigate();
  const router = useRouter();
  const { act, busy, error } = useAction();
  const p = d.prospect;
  const s = d.script;
  const tel = telLink(p.phone);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [logged, setLogged] = useState<Outcome | null>(null);
  const mobileKnown = Boolean(waLink(p.phone));
  const suggested: keyof typeof CHANNELS = s.channel === "whatsapp" && !mobileKnown ? (p.email ? "email" : "appel") : s.channel;
  const [channel, setChannel] = useState<keyof typeof CHANNELS>((p.channel as keyof typeof CHANNELS) || suggested);
  const [subject, setSubject] = useState(s.emailSubject);
  const [body, setBody] = useState(s.emailBody);
  const [sent, setSent] = useState<string | null>(null);
  const needsDate = outcome === "rdv" || outcome === "rappeler" || outcome === "interesse";

  async function save() {
    if (!outcome) return;
    const r = await act(() => logCallFn({ data: { contactId: p.contact_id, date: date || null, email, mobile, note, outcome } }));
    if (r) {
      setLogged(outcome);
      setOutcome(null);
      setNote("");
      setDate("");
      setMobile("");
      setEmail("");
      if (mobile) setChannel("whatsapp");
      else if (email) setChannel("email");
      if (mobile || email) await router.invalidate();
    }
  }

  async function next() {
    const q = await prospectionQueueFn({ data: {} });
    const n = [...q.due, ...q.fresh].find((x) => x.contact_id !== p.contact_id);
    if (n) await navigate({ params: { id: String(n.contact_id) }, to: "/pro/admin/prospection/$id" });
    else await navigate({ to: "/pro/admin/prospection" });
  }

  const wa = waLink(p.phone, s.whatsapp);
  const followUp = logged && ["interesse", "rdv", "rappeler"].includes(logged);

  return (
    <>
      <PageHead kicker={`Prospection · ${kindLabel(p.kind)}`} lead={s.angle} title={prospectName(p)}>
        <Link className="pro-btn-line" to="/pro/admin/prospection">
          ← Mes appels
        </Link>
      </PageHead>

      {p.do_not_contact ? <Notice tone="error">Ce contact a demandé à ne plus être appelé. Ne le contactez pas.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className="pro-grid-2">
        <div>
          <section className="pro-panel">
            <div className="px-call">
              {tel && !p.do_not_contact ? (
                <a className="px-call-btn" href={tel}>
                  Appeler · {p.phone}
                </a>
              ) : (
                <span className="pro-muted">Pas de numéro de téléphone.</span>
              )}
              <div className="px-call-meta">
                <Badge label={stageLabel(p.stage)} status={p.stage === "rdv" || p.stage === "interesse" ? "ok" : "muted"} />
                {p.attempts ? <span className="pro-muted">{p.attempts} appel(s) sans réponse</span> : null}
                {p.next_call_at ? <span className="pro-muted">Prévu le {fmtDate(p.next_call_at)}</span> : null}
              </div>
            </div>
            <dl className="px-facts">
              {p.company && (p.first_name || p.last_name) ? (
                <>
                  <dt>Contact</dt>
                  <dd>{[p.first_name, p.last_name].filter(Boolean).join(" ")}</dd>
                </>
              ) : null}
              {p.city ? (
                <>
                  <dt>Ville</dt>
                  <dd>{p.city}</dd>
                </>
              ) : null}
              {p.address ? (
                <>
                  <dt>Adresse</dt>
                  <dd>{p.address}</dd>
                </>
              ) : null}
              {p.email ? (
                <>
                  <dt>E-mail</dt>
                  <dd>
                    <a href={`mailto:${p.email}`}>{p.email}</a>
                  </dd>
                </>
              ) : null}
              {p.website ? (
                <>
                  <dt>Site</dt>
                  <dd>
                    <a href={p.website.startsWith("http") ? p.website : `https://${p.website}`} rel="noreferrer" target="_blank">
                      {p.website.replace(/^https?:\/\//, "")}
                    </a>
                  </dd>
                </>
              ) : null}
              {p.why ? (
                <>
                  <dt>Pourquoi l'appeler</dt>
                  <dd>{p.why}</dd>
                </>
              ) : null}
              {p.source_label ? (
                <>
                  <dt>Source</dt>
                  <dd>
                    {p.source_url ? (
                      <a href={p.source_url} rel="noreferrer" target="_blank">
                        {p.source_label}
                      </a>
                    ) : (
                      p.source_label
                    )}
                  </dd>
                </>
              ) : null}
              <dt>Suivi par</dt>
              <dd>{p.owner ?? "Non attribué"}</dd>
            </dl>
            <p className="pro-hint">
              <Link params={{ id: String(p.contact_id) }} to="/pro/admin/crm/$id">
                Modifier les coordonnées dans le CRM
              </Link>
            </p>
          </section>

          <section className="pro-panel">
            <h2 className="pro-h2">Le script</h2>
            <h3 className="px-step">1. Ouverture</h3>
            <p className="px-say">{s.opener}</p>
            <h3 className="px-step">2. Questions pour comprendre son besoin</h3>
            <ul className="px-points">
              {s.questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
            <h3 className="px-step">3. Ce que GLAM lui apporte</h3>
            <ul className="px-points">
              {s.pitch.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
            <h3 className="px-step">4. Conclure</h3>
            <p className="px-say">{s.close}</p>
            <h3 className="px-step">5. Avant de raccrocher</h3>
            <p className="px-say">
              {mobileKnown && p.email
                ? "Je vous envoie tout de suite notre présentation. C'est bien ce numéro sur WhatsApp ?"
                : "Pour vous envoyer notre présentation, quel est le meilleur numéro WhatsApp, ou votre e-mail ?"}{" "}
              (→ notez-le dans « Après l'appel »)
            </p>
            <h3 className="px-step">S'il répond…</h3>
            {s.objections.map(([q, a]) => (
              <details className="px-objection" key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </section>
        </div>

        <div>
          {edit && !p.do_not_contact ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Après l'appel</h2>
              {logged ? (
                <Notice tone="ok">
                  Enregistré : {outcomeLabel(logged)}.
                  {logged === "pas_repondu" ? " Il reviendra dans votre liste au prochain essai." : ""}
                </Notice>
              ) : null}
              <div className="px-outcomes">
                {(Object.keys(CALL_OUTCOMES) as Outcome[]).map((o) => (
                  <button
                    aria-pressed={outcome === o}
                    className={outcome === o ? "pro-btn" : "pro-btn-line"}
                    key={o}
                    onClick={() => {
                      setOutcome(o);
                      setDate(o === "rappeler" ? plusDays(2) : o === "interesse" ? plusDays(3) : "");
                    }}
                    type="button"
                  >
                    {CALL_OUTCOMES[o]}
                  </button>
                ))}
              </div>
              {outcome ? (
                <div className="pro-form" style={{ marginTop: "1rem" }}>
                  {needsDate ? (
                    <label className="pro-field">
                      <span className="pro-label">{outcome === "rdv" ? "Date du rendez-vous" : "Date du prochain appel"}</span>
                      <input onChange={(e) => setDate(e.target.value)} required={outcome === "rdv"} type="date" value={date} />
                    </label>
                  ) : null}
                  {outcome === "interesse" || outcome === "rdv" || outcome === "rappeler" ? (
                    <>
                      <label className="pro-field">
                        <span className="pro-label">Son mobile / WhatsApp</span>
                        <input inputMode="tel" onChange={(e) => setMobile(e.target.value)} placeholder={mobileKnown ? "Déjà connu" : "06 …"} value={mobile} />
                      </label>
                      <label className="pro-field">
                        <span className="pro-label">Son e-mail</span>
                        <input inputMode="email" onChange={(e) => setEmail(e.target.value)} placeholder={p.email ?? "nom@cabinet.ma"} type="email" value={email} />
                      </label>
                    </>
                  ) : null}
                  <label className="pro-field pro-field-wide">
                    <span className="pro-label">Note (facultatif)</span>
                    <textarea
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={outcome === "rdv" ? "Heure, avec qui, projet…" : "Ce qu'il a dit, nom de la bonne personne, projet en cours…"}
                      rows={3}
                      value={note}
                    />
                  </label>
                  <div className="pro-form-actions">
                    <button className="pro-btn" disabled={busy || (outcome === "rdv" && !date)} onClick={save} type="button">
                      {busy ? "Enregistrement…" : "Enregistrer le résultat"}
                    </button>
                  </div>
                </div>
              ) : !logged ? (
                <p className="pro-hint" style={{ marginTop: "0.75rem" }}>
                  Choisissez le résultat de l'appel. La date de rappel et le message de suivi sont préparés pour vous.
                </p>
              ) : null}
            </section>
          ) : null}

          {edit && followUp ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Envoyer le suivi</h2>
              <p className="pro-hint">
                Conseillé ici : {CHANNELS[suggested]}. WhatsApp pour la plupart, e-mail pour les structures plus formelles, appel pour ceux qui préfèrent le contact direct.
              </p>
              <div className="px-outcomes" style={{ marginBottom: "1rem" }}>
                {(Object.keys(CHANNELS) as (keyof typeof CHANNELS)[]).map((c) => (
                  <button className={channel === c ? "pro-btn" : "pro-btn-line"} key={c} onClick={() => setChannel(c)} type="button">
                    {CHANNELS[c]}
                  </button>
                ))}
              </div>
              {sent ? <Notice tone="ok">{sent}</Notice> : null}
              {channel === "whatsapp" ? (
                wa ? (
                  <>
                    <pre className="px-message">{s.whatsapp}</pre>
                    <a
                      className="pro-btn"
                      href={wa}
                      onClick={() => {
                        void act(() => sendFollowupFn({ data: { channel: "whatsapp", contactId: p.contact_id } }), { refresh: false }).then(
                          (r) => r && setSent("WhatsApp ouvert avec le message prêt : appuyez sur Envoyer dans WhatsApp."),
                        );
                      }}
                      rel="noreferrer"
                      target="_blank"
                    >
                      Ouvrir WhatsApp avec ce message
                    </a>
                  </>
                ) : (
                  <p className="pro-muted">
                    {p.phone ? "Numéro fixe : WhatsApp n'est pas possible. Envoyez l'e-mail, ou programmez simplement le rappel." : "Pas de numéro pour WhatsApp."}
                  </p>
                )
              ) : null}
              {channel === "email" ? (
                d.canEmail ? (
                  <div className="pro-form">
                    <label className="pro-field pro-field-wide">
                      <span className="pro-label">Objet</span>
                      <input onChange={(e) => setSubject(e.target.value)} value={subject} />
                    </label>
                    <label className="pro-field pro-field-wide">
                      <span className="pro-label">Message (vous pouvez le modifier)</span>
                      <textarea onChange={(e) => setBody(e.target.value)} rows={14} value={body} />
                    </label>
                    <div className="pro-form-actions">
                      <button
                        className="pro-btn"
                        disabled={busy}
                        onClick={() =>
                          void act(() => sendFollowupFn({ data: { body, channel: "email", contactId: p.contact_id, subject } }), { refresh: false }).then(
                            (r) => r && setSent(`E-mail envoyé à ${p.email}. Les réponses arriveront dans votre boîte.`),
                          )
                        }
                        type="button"
                      >
                        Envoyer l'e-mail
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="pro-muted">
                    {p.email ? "L'envoi d'e-mails n'est pas activé sur le site." : "Pas d'adresse e-mail : ajoutez-la dans le CRM ou utilisez WhatsApp."}
                  </p>
                )
              ) : null}
              {channel === "appel" ? (
                <p className="pro-muted">Pas de message : le rappel est déjà programmé dans votre liste et dans les relances du CRM.</p>
              ) : null}
            </section>
          ) : null}

          {logged ? (
            <section className="pro-panel">
              <button className="pro-btn" onClick={() => void next()} type="button">
                Prospect suivant →
              </button>
            </section>
          ) : null}

          <section className="pro-panel">
            <h2 className="pro-h2">Historique</h2>
            {d.calls.length ? (
              <ul className="pro-list">
                {d.calls.map((c) => (
                  <li key={c.id}>
                    <span className="pro-list-main">
                      <span className="pro-list-title">{outcomeLabel(c.outcome)}</span>
                      <span className="pro-list-meta">
                        {fmtDate(c.created_at, true)}
                        {c.author ? ` · ${c.author}` : ""}
                        {c.followup ? ` · suivi ${CHANNELS[c.followup as keyof typeof CHANNELS] ?? c.followup}` : ""}
                      </span>
                      {c.note ? <span className="pro-list-meta">{c.note}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-muted">Pas encore appelé.</p>
            )}
          </section>

          {edit ? <ProspectSettings d={d} /> : null}
        </div>
      </div>
    </>
  );
}

function ProspectSettings({ d }: { d: Awaited<ReturnType<typeof prospectFn>> }) {
  const p = d.prospect;
  const { act, busy, error } = useAction();
  const [ok, setOk] = useState(false);
  return (
    <section className="pro-panel">
      <details>
        <summary className="pro-h2" style={{ cursor: "pointer", fontSize: "1.2rem" }}>
          Réglages du prospect
        </summary>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {ok ? <Notice tone="ok">Enregistré.</Notice> : null}
        <form
          className="pro-form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const g = (k: string) => String(f.get(k) ?? "");
            void act(() =>
              saveProspectFn({
                data: {
                  address: g("address"),
                  channel: (g("channel") || null) as keyof typeof CHANNELS | null,
                  contactId: p.contact_id,
                  next_call_at: g("next_call_at") || null,
                  owner_id: d.manager ? Number(g("owner_id")) || null : undefined,
                  priority: Number(g("priority")) || 2,
                  stage: g("stage") as keyof typeof PROSPECT_STAGES,
                  website: g("website"),
                  why: g("why"),
                },
              }),
            ).then((r) => setOk(Boolean(r)));
          }}
          style={{ marginTop: "1rem" }}
        >
          <label className="pro-field">
            <span className="pro-label">Étape</span>
            <select defaultValue={p.stage} name="stage">
              {Object.entries(PROSPECT_STAGES).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="pro-field">
            <span className="pro-label">Priorité</span>
            <select defaultValue={String(p.priority)} name="priority">
              <option value="1">Haute</option>
              <option value="2">Normale</option>
              <option value="3">Basse</option>
            </select>
          </label>
          <label className="pro-field">
            <span className="pro-label">Prochain appel</span>
            <input defaultValue={p.next_call_at ?? ""} name="next_call_at" type="date" />
          </label>
          <label className="pro-field">
            <span className="pro-label">Suivi préféré</span>
            <select defaultValue={p.channel ?? ""} name="channel">
              <option value="">Selon la cible</option>
              {Object.entries(CHANNELS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {d.manager ? (
            <label className="pro-field">
              <span className="pro-label">Commercial</span>
              <select defaultValue={p.owner_id ? String(p.owner_id) : ""} name="owner_id">
                <option value="">Non attribué</option>
                {d.team.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="pro-field">
            <span className="pro-label">Site web</span>
            <input defaultValue={p.website ?? ""} name="website" />
          </label>
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Adresse</span>
            <input defaultValue={p.address ?? ""} name="address" />
          </label>
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Pourquoi l'appeler</span>
            <textarea defaultValue={p.why ?? ""} name="why" rows={3} />
          </label>
          <div className="pro-form-actions">
            <button className="pro-btn" disabled={busy} type="submit">
              Enregistrer
            </button>
          </div>
        </form>
      </details>
    </section>
  );
}
