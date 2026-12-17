import { createFileRoute, Link, redirect } from "@tanstack/react-router";

import { isStaff } from "@/lib/pro/perms";

import { Badge, Empty, fmtDate, fmtMoney, PageHead, Stat, whatsappLink } from "@/components/glam/pro-ui";
import { dashboardFn, QUOTE_STATUS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/")({
  beforeLoad: ({ context }) => {
    if (isStaff(context.me.user.role)) throw redirect({ to: "/pro/admin" });
  },
  loader: () => dashboardFn(),
  head: () => ({ meta: [{ title: "Tableau de bord · Espace pro | GLAM lighting" }] }),
  component: Dashboard,
});

function Dashboard() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const wa = whatsappLink(me.advisor?.whatsapp, `Bonjour ${me.advisor?.name ?? ""}, `);
  return (
    <>
      <section className="pro-hero">
        <img alt="" src="/assets/hd/886-0.webp" />
        <div className="pro-hero-copy">
          <p className="pro-kicker">{me.company?.tier_name ?? "Espace professionnel"}</p>
          <h1 className="pro-title">Bonjour {me.user.first_name}</h1>
          <p>{me.company?.name}</p>
        </div>
      </section>

      <div className="pro-stats">
        <Stat label="Projets en cours" to="/pro/projets" value={d.counts.projects} />
        <Stat label="Demandes de devis" note={d.counts.quotesReceived ? `${d.counts.quotesReceived} devis à consulter` : undefined} to="/pro/devis" value={d.counts.quotesPending + d.counts.quotesReceived} />
        <Stat label="Commandes en cours" to="/pro/commandes" value={d.counts.orders} />
        <Stat label="Favoris" to="/pro/favoris" value={d.counts.favorites} />
      </div>

      <div className="pro-grid-2">
        <div>
          <section className="pro-panel">
            <div className="pro-panel-head">
              <h2 className="pro-h2">Projets récents</h2>
              <Link className="pro-link" to="/pro/projets">
                Tous les projets
              </Link>
            </div>
            {d.recent.length ? (
              <ul className="pro-list">
                {d.recent.map((p) => (
                  <li key={p.id}>
                    <span className="pro-list-main">
                      <Link params={{ id: String(p.id) }} to="/pro/projets/$id">
                        {p.name}
                      </Link>
                      <span className="pro-list-meta">
                        {[p.client, p.location].filter(Boolean).join(" · ") || "Sans client renseigné"} · {p.items} luminaire{p.items > 1 ? "s" : ""}
                      </span>
                    </span>
                    <span className="pro-list-meta">Modifié le {fmtDate(p.updated_at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                action={
                  <Link className="pro-btn" to="/pro/projets">
                    Créer un projet
                  </Link>
                }
                title="Aucun projet pour l'instant"
              >
                Créez un projet, organisez-le par espace et transformez votre sélection en demande de devis.
              </Empty>
            )}
          </section>

          <section className="pro-panel">
            <div className="pro-panel-head">
              <h2 className="pro-h2">Derniers devis</h2>
              <Link className="pro-link" to="/pro/devis">
                Tous les devis
              </Link>
            </div>
            {d.lastQuotes.length ? (
              <ul className="pro-list">
                {d.lastQuotes.map((q) => (
                  <li key={q.id}>
                    <span className="pro-list-main">
                      <Link params={{ id: String(q.id) }} to="/pro/devis/$id">
                        {q.number}
                      </Link>
                      <span className="pro-list-meta">
                        {fmtDate(q.updated_at)}
                        {q.total_ht != null && q.status === "devis_envoye" ? ` · ${fmtMoney(q.total_ht)} HT` : ""}
                      </span>
                    </span>
                    <Badge label={QUOTE_STATUS[q.status] ?? q.status} status={q.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-muted">Vos demandes de devis apparaîtront ici.</p>
            )}
          </section>
        </div>

        <div>
          <section className="pro-panel">
            <h2 className="pro-h2">Votre conseiller</h2>
            {me.advisor ? (
              <>
                <p style={{ margin: 0, fontFamily: "var(--g-serif)", fontSize: "1.5rem" }}>{me.advisor.name}</p>
                {me.advisor.title ? <p className="pro-muted" style={{ margin: "0.2rem 0 1rem" }}>{me.advisor.title}</p> : null}
                <div className="pro-head-actions">
                  {wa ? (
                    <a className="pro-btn" href={wa} rel="noreferrer" target="_blank">
                      WhatsApp
                    </a>
                  ) : null}
                  {me.advisor.phone ? (
                    <a className="pro-btn-ghost" href={`tel:${me.advisor.phone.replace(/\s/g, "")}`}>
                      Appeler
                    </a>
                  ) : null}
                  {me.advisor.email ? (
                    <a className="pro-btn-ghost" href={`mailto:${me.advisor.email}`}>
                      E-mail
                    </a>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <p className="pro-muted">Un conseiller vous sera attribué très prochainement. En attendant, le showroom vous répond.</p>
                <div className="pro-head-actions">
                  <a className="pro-btn-ghost" href="tel:+212537670262">
                    05 37 67 02 62
                  </a>
                </div>
              </>
            )}
          </section>

          <section className="pro-panel">
            <div className="pro-panel-head">
              <h2 className="pro-h2">Notifications</h2>
              <Link className="pro-link" to="/pro/notifications">
                Tout voir
              </Link>
            </div>
            {d.notes.length ? (
              <ul className="pro-list">
                {d.notes.map((n) => (
                  <li key={n.id}>
                    <span className="pro-list-main">
                      {n.link ? <a href={n.link}>{n.title}</a> : <span className="pro-list-title">{n.title}</span>}
                      <span className="pro-list-meta">{fmtDate(n.created_at, true)}</span>
                    </span>
                    {!n.read_at ? <Badge label="Nouveau" status="nouvelle" /> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-muted">Rien de nouveau.</p>
            )}
          </section>

          {d.offers.length ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Offres réservées</h2>
              <ul className="pro-list">
                {d.offers.map((o) => (
                  <li key={o.id}>
                    <span className="pro-list-main">
                      <span className="pro-list-title">{o.title}</span>
                      {o.body ? <span className="pro-list-meta">{o.body}</span> : null}
                      {o.ends_at ? <span className="pro-list-meta">Jusqu'au {fmtDate(o.ends_at)}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="pro-panel">
            <h2 className="pro-h2">Raccourcis</h2>
            <div className="pro-chips">
              <Link to="/pro/catalogue">Catalogue pro</Link>
              <Link to="/pro/bibliotheque">Fiches et plans</Link>
              <Link to="/pro/services">Demander une étude</Link>
              <Link to="/pro/conditions">Mes conditions</Link>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
