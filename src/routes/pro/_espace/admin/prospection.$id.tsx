import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { mad } from "@/components/glam/admin-ui";
import { Badge, fmtDate, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { ScorePanel } from "@/components/glam/score-ui";
import { kindLabel, outcomeLabel, prospectName, stageLabel, stepLabel, telLink, waLink, whatsappNumber } from "@/components/glam/prospection-ui";
import { logCallFn, prospectFn, prospectionQueueFn, saveProspectFn, sendFollowupFn } from "@/lib/admin/prospection.functions";
import { CALL_OUTCOMES, CHANNELS, PROSPECT_STAGES } from "@/lib/admin/prospection-options";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/prospection/$id")({
  loader: ({ params }) => prospectFn({ data: { id: Number(params.id) || 0 } }),
  head: () => ({ meta: [{ title: "Fiche d'appel · Prospection | GLAM lighting" }] }),
  component: CallCard,
});

type Outcome = keyof typeof CALL_OUTCOMES;

/** Outcomes that start the J2 → J30 follow-up sequence. */
const STARTS_SEQ: Outcome[] = ["interesse", "catalogue_demande", "devis_demande"];
/** Outcomes after which a message is sent to the prospect. */
const SEND_AFTER: Outcome[] = [...STARTS_SEQ, "rdv", "rappeler"];
/** Outcomes where the rep may note a new mobile or e-mail. */
const ASK_CONTACT: Outcome[] = [...STARTS_SEQ, "rdv", "rappeler", "mauvais_interlocuteur"];
const DEFAULT_DAYS: Partial<Record<Outcome, number>> = {
  catalogue_demande: 2,
  deja_equipe: 180,
  devis_demande: 2,
  interesse: 2,
  mauvais_interlocuteur: 1,
  rappeler: 2,
};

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
  const tel = telLink(p.phone || p.mobile);
  const telMobile = p.phone && p.mobile && p.mobile.replace(/\D/g, "") !== p.phone.replace(/\D/g, "") ? telLink(p.mobile) : null;
  const realEmail = p.email && !/@.*monlum/i.test(p.email) ? p.email : null;
  const step = stepLabel(p);
  const buys = d.purchases;
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [logged, setLogged] = useState<Outcome | null>(null);
  const waNumber = whatsappNumber(p);
  const mobileKnown = Boolean(waNumber);
  const suggested: keyof typeof CHANNELS = s.channel === "whatsapp" && !mobileKnown ? (realEmail ? "email" : "appel") : s.channel;
  const [channel, setChannel] = useState<keyof typeof CHANNELS>((p.channel as keyof typeof CHANNELS) || suggested);
  const [subject, setSubject] = useState(d.relance ? d.relance.emailSubject : s.emailSubject);
  const [body, setBody] = useState(d.relance ? d.relance.emailBody : s.emailBody);
  const [sent, setSent] = useState<string | null>(null);
  const needsDate = outcome !== null && (outcome === "rdv" || outcome in DEFAULT_DAYS);

  async function save() {
    if (!outcome) return;
    const r = await act(() => logCallFn({ data: { contactId: p.contact_id, date: date || null, email, mobile, note, outcome } }));
    if (r) {
      // A new sequence starts with the presentation message (J0), not the pending reminder.
      if (STARTS_SEQ.includes(outcome)) {
        setSubject(s.emailSubject);
        setBody(s.emailBody);
      }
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

  // Before any result: the reminder of the sequence (J2…J30) if one is due. After a positive call: the presentation.
  const useRelance = Boolean(d.relance) && !logged;
  const waText = useRelance && d.relance ? d.relance.whatsapp : s.whatsapp;
  const wa = waLink(waNumber, waText);
  const followUp = !p.direction_only && ((logged && SEND_AFTER.includes(logged)) || useRelance);

  return (
    <>
      <PageHead kicker={`Prospection · ${kindLabel(p.kind)}`} lead={s.angle} title={prospectName(p)}>
        <Link className="pro-btn-line" to="/pro/admin/prospection">
          ← Mes appels
        </Link>
      </PageHead>

      {p.direction_only ? <Notice tone="error">Client stratégique mis de côté : ne l'appelez pas. Seul un administrateur peut l'activer.</Notice> : null}
      {p.do_not_contact ? <Notice tone="error">Ce contact a demandé à ne plus être appelé. Ne le contactez pas.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className="pro-grid-2">
        <div>
          <section className="pro-panel">
            <div className="px-call">
              {p.direction_only ? null : tel && !p.do_not_contact ? (
                <>
                  <a className="px-call-btn" href={tel}>
                    Appeler · {p.phone || p.mobile}
                  </a>
                  {telMobile ? (
                    <a className="pro-btn-line" href={telMobile}>
                      Mobile · {p.mobile}
                    </a>
                  ) : null}
                </>
              ) : (
                <span className="pro-muted">Pas de numéro de téléphone.</span>
              )}
              <div className="px-call-meta">
                <Badge label={step ?? stageLabel(p.stage)} status={p.stage === "rdv" || p.stage === "interesse" || p.stage === "devis" ? "ok" : "muted"} />
                {d.recovery ? <Badge label="Client à relancer" status="ok" /> : null}
                {p.attempts ? <span className="pro-muted">{p.attempts} appel(s) sans réponse</span> : null}
                {p.next_call_at ? <span className="pro-muted">Prévu le {fmtDate(p.next_call_at)}</span> : null}
              </div>
            </div>
            <dl className="px-facts">
              {p.company && (p.first_name || p.last_name) ? (
                <>
                  <dt>{p.company_contact_id ? "Société" : "Contact"}</dt>
                  <dd>{p.company_contact_id ? p.company : [p.first_name, p.last_name].filter(Boolean).join(" ")}</dd>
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
              {realEmail ? (
                <>
                  <dt>E-mail</dt>
                  <dd>
                    <a href={`mailto:${realEmail}`}>{realEmail}</a>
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

          {d.score ? <ScorePanel score={d.score} /> : null}
          {buys.n || d.recovery ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Déjà client chez GLAM</h2>
              {buys.n ? (
                <>
                  <p>
                    <strong>{mad(buys.total)} TTC</strong>{" "}
                    {buys.n > 1 ? `en ${buys.n} achats, du ${fmtDate(buys.first_at)} au ${fmtDate(buys.last_at)}.` : `en 1 achat, le ${fmtDate(buys.last_at)}.`}
                  </p>
                  {buys.brands.length ? <p className="pro-hint">Marques achetées : {buys.brands.map((b) => b.brand).join(", ")}</p> : null}
                  <ul className="pro-list">
                    {buys.sales.map((v) => (
                      <li key={v.id}>
                        <span className="pro-list-main">
                          <Link params={{ id: String(v.id) }} to="/pro/admin/ventes/$id">
                            {fmtDate(v.sold_at)} · {mad(v.total_ttc)}
                          </Link>
                          {v.items ? <span className="pro-list-meta">{v.items}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="pro-muted">Marqué client dans l'ERP, mais aucun achat n'est rattaché à sa fiche. Demandez-lui sur quels projets il a travaillé avec GLAM.</p>
              )}
            </section>
          ) : null}

          {p.strategic ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Consignes de la direction</h2>
              <p style={{ whiteSpace: "pre-wrap" }}>{p.strategic_brief || "Aucune consigne écrite : demandez au gérant avant d'appeler."}</p>
            </section>
          ) : null}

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
              {mobileKnown && realEmail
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
          {edit && !p.do_not_contact && !p.direction_only ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Après l'appel</h2>
              {logged ? (
                <Notice tone="ok">
                  Enregistré : {outcomeLabel(logged)}.
                  {logged === "pas_repondu" ? " Il reviendra dans votre liste au prochain essai." : ""}
                  {logged && STARTS_SEQ.includes(logged) ? " Les relances J2, J7, J15 et J30 apparaîtront dans votre liste à leur date." : ""}
                </Notice>
              ) : null}
              <div className="px-outcomes">
                {(Object.keys(CALL_OUTCOMES) as Outcome[]).filter((o) => o !== "relance" || Boolean(d.relance)).map((o) => (
                  <button
                    aria-pressed={outcome === o}
                    className={outcome === o ? "pro-btn" : "pro-btn-line"}
                    key={o}
                    onClick={() => {
                      setOutcome(o);
                      const n = DEFAULT_DAYS[o];
                      setDate(n ? plusDays(n) : "");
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
                  {ASK_CONTACT.includes(outcome) ? (
                    <>
                      <label className="pro-field">
                        <span className="pro-label">{outcome === "mauvais_interlocuteur" ? "Mobile de la bonne personne" : "Son mobile / WhatsApp"}</span>
                        <input inputMode="tel" onChange={(e) => setMobile(e.target.value)} placeholder={mobileKnown ? "Déjà connu" : "06 …"} value={mobile} />
                      </label>
                      <label className="pro-field">
                        <span className="pro-label">Son e-mail</span>
                        <input inputMode="email" onChange={(e) => setEmail(e.target.value)} placeholder={p.email ?? "nom@cabinet.ma"} type="email" value={email} />
                      </label>
                    </>
                  ) : null}
                  <label className="pro-field pro-field-wide">
                    <span className="pro-label">{outcome === "mauvais_interlocuteur" ? "Nom de la bonne personne (obligatoire)" : "Note (facultatif)"}</span>
                    <textarea
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={outcome === "rdv" ? "Heure, avec qui, projet…" : "Ce qu'il a dit, nom de la bonne personne, projet en cours…"}
                      rows={3}
                      value={note}
                    />
                  </label>
                  <div className="pro-form-actions">
                    <button
                      className="pro-btn"
                      disabled={busy || (outcome === "rdv" && !date) || (outcome === "mauvais_interlocuteur" && !note.trim())}
                      onClick={save}
                      type="button"
                    >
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
              <h2 className="pro-h2">{useRelance && d.relance ? `Relance J${d.relance.day} à envoyer` : "Envoyer le suivi"}</h2>
              {useRelance ? (
                <p className="pro-hint">Relisez le message, envoyez-le, puis cliquez « Relance envoyée » dans « Après l'appel ». Rien ne part sans vous.</p>
              ) : null}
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
                    <pre className="px-message">{waText}</pre>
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
                    {p.phone || p.mobile ? "Numéro fixe : WhatsApp n'est pas possible. Envoyez l'e-mail, ou programmez simplement le rappel." : "Pas de numéro pour WhatsApp."}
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
                            (r) => r && setSent(`E-mail envoyé à ${realEmail}. Les réponses arriveront dans votre boîte.`),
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
                    {realEmail ? "L'envoi d'e-mails n'est pas activé sur le site." : "Pas d'adresse e-mail : ajoutez-la dans le CRM ou utilisez WhatsApp."}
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
