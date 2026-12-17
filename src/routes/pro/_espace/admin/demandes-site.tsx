import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Badge, Empty, fmtDate, Notice, PageHead, useAction, whatsappLink } from "@/components/glam/pro-ui";
import { INQUIRY_KINDS, INQUIRY_STATUS, PROFILES, SLOTS } from "@/lib/site/inquiry-options";
import { inquiriesFn, updateInquiryFn } from "@/lib/site/inquiry.functions";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/demandes-site")({
  validateSearch: z.object({ ouvrir: z.coerce.number().int().optional().catch(undefined), statut: z.string().max(20).optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ statut: search.statut }),
  loader: ({ deps }) => inquiriesFn({ data: { status: deps.statut || undefined } }),
  head: () => ({ meta: [{ title: "Demandes du site · CRM | GLAM lighting" }] }),
  component: Requests,
});

const TONE: Record<string, string> = { en_cours: "en_cours", nouvelle: "nouvelle", spam: "annulee", traitee: "livree" };

function Requests() {
  const d = Route.useLoaderData();
  const s = Route.useSearch();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "crm", "edit");
  const { act, error } = useAction();
  const [open, setOpen] = useState<number | null>(s.ouvrir ?? null);
  const total = Object.entries(d.counts).filter(([k]) => k !== "spam").reduce((a, [, n]) => a + n, 0);
  return (
    <>
      <PageHead
        kicker="CRM & clients"
        lead="Rendez-vous et demandes envoyés depuis le site. Chaque demande crée ou complète la fiche du contact et ajoute une relance à faire."
        title="Demandes du site"
      />
      {!d.mail ? (
        <Notice>
          Les e-mails automatiques (alerte à l'équipe, accusé de réception au client) ne partent pas encore : ajoutez la clé Brevo <code>BREVO_API_KEY</code> dans Vercel. Les demandes sont bien enregistrées ici et signalées dans les notifications.
        </Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="pro-chips" style={{ margin: "1rem 0" }}>
        <a aria-pressed={!s.statut} href="/pro/admin/demandes-site">
          À voir ({total})
        </a>
        {Object.entries(INQUIRY_STATUS).map(([k, v]) => (
          <a aria-pressed={s.statut === k} href={`/pro/admin/demandes-site?statut=${k}`} key={k}>
            {v} ({d.counts[k] ?? 0})
          </a>
        ))}
      </div>
      {d.rows.length ? (
        <ul className="ax-requests">
          {d.rows.map((r) => {
            const wa = r.phone ? whatsappLink(r.phone.replace(/\D/g, "").replace(/^0/, "212"), `Bonjour ${r.name}, GLAM lighting au sujet de votre demande ${r.number}.`) : null;
            const isOpen = open === r.id;
            return (
              <li className={`pro-panel ax-request${r.status === "nouvelle" ? " ax-request-new" : ""}`} key={r.id}>
                <button aria-expanded={isOpen} className="ax-request-head" onClick={() => setOpen(isOpen ? null : r.id)} type="button">
                  <span>
                    <strong>{r.name}</strong> · {INQUIRY_KINDS[r.kind as keyof typeof INQUIRY_KINDS] ?? r.kind}
                    {r.product_label ? ` · ${r.product_label}` : ""}
                    {r.preferred_date ? ` · le ${fmtDate(r.preferred_date)}` : ""}
                  </span>
                  <span className="pro-head-actions">
                    <span className="pro-muted pro-small">
                      {r.number} · {fmtDate(r.created_at, true)}
                    </span>
                    <Badge label={INQUIRY_STATUS[r.status as keyof typeof INQUIRY_STATUS] ?? r.status} status={TONE[r.status] ?? "envoyee"} />
                  </span>
                </button>
                {isOpen ? (
                  <div className="ax-request-body">
                    <dl className="ax-dl">
                      {r.phone ? (
                        <>
                          <dt>Téléphone</dt>
                          <dd>
                            <a href={`tel:${r.phone.replace(/\s/g, "")}`}>{r.phone}</a>
                            {wa ? (
                              <a className="ax-wa" href={wa} rel="noreferrer" target="_blank">
                                WhatsApp
                              </a>
                            ) : null}
                          </dd>
                        </>
                      ) : null}
                      {r.email ? (
                        <>
                          <dt>E-mail</dt>
                          <dd>
                            <a href={`mailto:${r.email}?subject=${encodeURIComponent(`Votre demande ${r.number}`)}`}>{r.email}</a>
                          </dd>
                        </>
                      ) : null}
                      {r.city ? (
                        <>
                          <dt>Ville</dt>
                          <dd>{r.city}</dd>
                        </>
                      ) : null}
                      {r.profile ? (
                        <>
                          <dt>Profil</dt>
                          <dd>{PROFILES[r.profile as keyof typeof PROFILES] ?? r.profile}</dd>
                        </>
                      ) : null}
                      {r.product_label ? (
                        <>
                          <dt>Produit</dt>
                          <dd>
                            {r.slug ? (
                              <a href={`/produit/${r.slug}`} rel="noreferrer" target="_blank">
                                {r.product_label}
                              </a>
                            ) : (
                              r.product_label
                            )}
                            {r.variant ? ` · ${r.variant}` : ""}
                          </dd>
                        </>
                      ) : null}
                      {r.preferred_date ? (
                        <>
                          <dt>Rendez-vous souhaité</dt>
                          <dd>
                            {fmtDate(r.preferred_date)}
                            {r.preferred_slot ? `, ${SLOTS[r.preferred_slot as keyof typeof SLOTS] ?? r.preferred_slot}` : ""}
                          </dd>
                        </>
                      ) : null}
                      {r.message ? (
                        <>
                          <dt>Message</dt>
                          <dd className="ax-pre">{r.message}</dd>
                        </>
                      ) : null}
                      <dt>Envoyée depuis</dt>
                      <dd>{r.source_url ?? "—"}</dd>
                      <dt>E-mails</dt>
                      <dd>
                        {r.notify_sent ? "Alerte équipe envoyée" : "Pas d'alerte e-mail"} · {r.ack_sent ? "accusé de réception envoyé au client" : "pas d'accusé de réception e-mail"}
                      </dd>
                      {r.handler ? (
                        <>
                          <dt>Suivi</dt>
                          <dd>
                            {r.handler}, {fmtDate(r.handled_at, true)}
                          </dd>
                        </>
                      ) : null}
                    </dl>
                    <div className="pro-form-actions">
                      {r.contact_id ? (
                        <Link className="pro-btn-line" params={{ id: String(r.contact_id) }} to="/pro/admin/crm/$id">
                          Fiche du contact
                        </Link>
                      ) : null}
                      {edit
                        ? (Object.keys(INQUIRY_STATUS) as (keyof typeof INQUIRY_STATUS)[])
                            .filter((k) => k !== r.status)
                            .map((k) => (
                              <button className={k === "traitee" ? "pro-btn" : "pro-btn-line"} key={k} onClick={() => act(() => updateInquiryFn({ data: { id: r.id, status: k } }))} type="button">
                                {k === "traitee" ? "Marquer traitée" : k === "en_cours" ? "En cours" : k === "spam" ? "Indésirable" : "Remettre en nouvelle"}
                              </button>
                            ))
                        : null}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty title="Aucune demande">Les rendez-vous et demandes envoyés depuis le site apparaissent ici.</Empty>
      )}
    </>
  );
}
