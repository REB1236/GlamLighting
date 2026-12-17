import { createFileRoute, Link } from "@tanstack/react-router";

import { mad } from "@/components/glam/admin-ui";
import { Empty, fmtDate, PageHead, useAction, whatsappLink } from "@/components/glam/pro-ui";
import { contactName, followUpsFn, setNoteDoneFn } from "@/lib/admin/crm.functions";
import { NOTE_KINDS } from "@/lib/admin/options";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/relances")({
  loader: () => followUpsFn(),
  head: () => ({ meta: [{ title: "Relances · CRM | GLAM lighting" }] }),
  component: FollowUps,
});

function FollowUps() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "crm", "edit");
  const { act } = useAction();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHead kicker="CRM & clients" lead="Les relances prévues sur les fiches contacts, et les devis envoyés aux pros depuis plus d'une semaine sans réponse." title="Relances" />
      <section className="pro-panel">
        <h2 className="pro-h2">Contacts à rappeler ({d.notes.length})</h2>
        {d.notes.length ? (
          <ul className="pro-list">
            {d.notes.map((n) => {
              const wa = n.phone ? whatsappLink(n.phone.replace(/^0/, "212")) : null;
              return (
                <li key={n.id}>
                  <span className="pro-list-main">
                    <Link params={{ id: String(n.contact_id) }} to="/pro/admin/crm/$id">
                      {contactName(n)}
                    </Link>
                    <span className="pro-list-meta">
                      {NOTE_KINDS[n.kind as keyof typeof NOTE_KINDS] ?? n.kind} · {n.body.slice(0, 140)}
                    </span>
                    <span className="pro-list-meta">
                      {n.phone ? <a href={`tel:${n.phone.replace(/\s/g, "")}`}>{n.phone}</a> : null}
                      {wa ? (
                        <>
                          {" · "}
                          <a href={wa} rel="noreferrer" target="_blank">
                            WhatsApp
                          </a>
                        </>
                      ) : null}
                      {n.author ? ` · suivi par ${n.author}` : ""}
                    </span>
                  </span>
                  <span className="pro-head-actions">
                    <span className={n.due_at < today ? "ax-red" : n.due_at === today ? "ax-brass" : "pro-muted"}>
                      {n.due_at === today ? "Aujourd'hui" : fmtDate(n.due_at)}
                    </span>
                    {edit ? (
                      <button className="pro-btn-line" onClick={() => act(() => setNoteDoneFn({ data: { done: true, id: n.id } }))} type="button">
                        Fait
                      </button>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="Aucune relance prévue">Ajoutez une date de relance dans une fiche contact pour la retrouver ici.</Empty>
        )}
      </section>
      <section className="pro-panel">
        <h2 className="pro-h2">Devis sans réponse ({d.quotes.length})</h2>
        {d.quotes.length ? (
          <ul className="pro-list">
            {d.quotes.map((q) => (
              <li key={q.id}>
                <span className="pro-list-main">
                  <Link params={{ id: String(q.id) }} to="/pro/admin/devis/$id">
                    {q.number}
                  </Link>
                  <span className="pro-list-meta">{q.company}</span>
                </span>
                <span className="pro-list-meta">
                  envoyé le {fmtDate(q.updated_at)}
                  {q.total_ht ? ` · ${mad(q.total_ht)} HT` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pro-muted">Aucun devis en attente depuis plus de 7 jours.</p>
        )}
      </section>
    </>
  );
}
