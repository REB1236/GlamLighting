import { createFileRoute, Link } from "@tanstack/react-router";

import { Columns, Delta, Kpi, mad, pct } from "@/components/glam/admin-ui";
import { ObjectiveAlert } from "@/components/glam/objective-alert";
import { fmtDate, PageHead } from "@/components/glam/pro-ui";
import { dashboardKpiFn } from "@/lib/admin/dashboard.functions";
import { SALE_STATUS } from "@/lib/admin/options";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/")({
  loader: () => dashboardKpiFn(),
  head: () => ({ meta: [{ title: "Dashboard · Administration | GLAM lighting" }] }),
  component: Dashboard,
});

function Dashboard() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const role = me.user.role;
  const days = d.days.map((x) => ({ label: x.day.slice(8), value: x.ttc }));
  const nothingYet = !d.recent.length && !d.stock?.items && !d.low.length;
  return (
    <>
      <PageHead kicker="Administration & Management" lead="Les chiffres du showroom et de l'espace pro, mis à jour à chaque vente, devis ou mouvement de stock." title={`Bonjour ${me.user.first_name}`}>
        {can(role, "commandes", "edit") ? (
          <Link className="pro-btn" to="/pro/admin/ventes/$id" params={{ id: "nouveau" }}>
            Enregistrer une vente
          </Link>
        ) : null}
      </PageHead>

      {d.objective.alert ? <ObjectiveAlert status={d.objective} /> : null}

      {nothingYet ? (
        <section className="pro-panel ax-start">
          <h2 className="pro-h2">Pour démarrer</h2>
          <ol>
            {can(role, "stocks", "edit") ? (
              <li>
                <Link to="/pro/admin/stocks">Créez votre inventaire</Link> : reprenez les quantités du catalogue ou importez votre fichier Excel.
              </li>
            ) : null}
            {can(role, "commandes", "edit") ? (
              <li>
                <Link to="/pro/admin/ventes/$id" params={{ id: "nouveau" }}>Enregistrez les ventes du showroom</Link> : le stock se met à jour tout seul.
              </li>
            ) : null}
            {can(role, "crm", "edit") ? (
              <li>
                <Link to="/pro/admin/crm">Ajoutez vos clients et prospects</Link>, ou importez votre liste.
              </li>
            ) : null}
            {can(role, "users", "edit") ? (
              <li>
                <Link to="/pro/admin/utilisateurs">Invitez l'équipe</Link> : vendeurs et direction, chacun avec ses accès.
              </li>
            ) : null}
          </ol>
        </section>
      ) : null}

      <div className="ax-kpis">
        <Kpi label="Ventes du jour" note={`${d.today.count} vente(s)`} to="/pro/admin/ventes" value={mad(d.today.ttc)} />
        <Kpi
          delta={<Delta before={d.prev.ttc} now={d.month.ttc} />}
          label="Chiffre d'affaires du mois (TTC)"
          note={d.prev.ttc ? "vs même période du mois dernier" : `${d.month.count} vente(s)`}
          to={can(role, "finance") ? "/pro/admin/finance" : "/pro/admin/ventes"}
          value={mad(d.month.ttc)}
        />
        {d.costs ? (
          <Kpi
            label="Marge brute du mois (HT)"
            note={d.month.missingCost ? `${d.month.missingCost} ligne(s) sans prix d'achat` : pct(d.month.marginRate)}
            to="/pro/admin/finance"
            value={mad(d.month.margin)}
          />
        ) : (
          <Kpi label="Panier moyen du mois" value={mad(d.month.avg)} />
        )}
        {d.stock ? (
          <Kpi label="Valeur du stock (prix d'achat)" note={`${d.stock.pieces} pièce(s)${d.stock.missingCost ? ` · ${d.stock.missingCost} sans prix` : ""}`} to="/pro/admin/stocks" value={mad(d.stock.value)} />
        ) : null}
        <Kpi label="Demandes du site" note="rendez-vous et devis à traiter" to="/pro/admin/demandes-site" tone={d.siteRequests ? "alert" : undefined} value={d.siteRequests} />
        <Kpi label="Devis à préparer" note={d.quotes.toChase ? `${d.quotes.toChase} en attente de réponse client` : undefined} to="/pro/admin/devis" tone={d.quotes.toDo ? "alert" : undefined} value={d.quotes.toDo} />
        <Kpi label="Relances du jour" note={d.followUps.late ? `${d.followUps.late} en retard` : undefined} to="/pro/admin/relances" tone={d.followUps.late ? "alert" : undefined} value={d.followUps.due} />
        <Kpi label="Stock bas ou en rupture" to="/pro/admin/stocks?filter=low" tone={d.low.length ? "alert" : undefined} value={d.low.length} />
        <Kpi label="Livraisons à faire" note={d.orders.open ? `+ ${d.orders.open} commande(s) pro en cours` : undefined} to="/pro/admin/livraisons" value={d.deliveries} />
        <Kpi label="Nouveaux contacts du mois" to="/pro/admin/crm" value={d.newContacts} />
        {d.pendingAccounts ? <Kpi label="Comptes pros à valider" to="/pro/admin/comptes" tone="alert" value={d.pendingAccounts} /> : null}
        {d.services ? <Kpi label="Demandes de service" to="/pro/admin/demandes" tone="alert" value={d.services} /> : null}
      </div>

      <div className="pro-grid-2">
        <section className="pro-panel">
          <div className="pro-panel-head">
            <h2 className="pro-h2">Ventes des 30 derniers jours</h2>
          </div>
          <Columns data={days} />
          <h3 className="pro-h3" style={{ marginTop: "1.5rem" }}>
            Meilleures ventes du mois
          </h3>
          {d.top.length ? (
            <ul className="pro-list">
              {d.top.map((t) => (
                <li key={t.label}>
                  <span className="pro-list-main">
                    {t.slug ? <a href={`/produit/${t.slug}`}>{t.label}</a> : <span className="pro-list-title">{t.label}</span>}
                  </span>
                  <span className="pro-list-meta">
                    {t.qty} · {mad(t.ttc)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pro-muted">Aucune vente ce mois-ci pour l'instant.</p>
          )}
        </section>
        <div>
          <section className="pro-panel">
            <div className="pro-panel-head">
              <h2 className="pro-h2">Dernières ventes</h2>
              <Link className="pro-link" to="/pro/admin/ventes">
                Toutes
              </Link>
            </div>
            {d.recent.length ? (
              <ul className="pro-list">
                {d.recent.map((s) => (
                  <li key={s.id}>
                    <span className="pro-list-main">
                      <Link params={{ id: String(s.id) }} to="/pro/admin/ventes/$id">
                        {s.number}
                      </Link>
                      <span className="pro-list-meta">
                        {fmtDate(s.sold_at)}
                        {s.customer ? ` · ${s.customer}` : ""}
                      </span>
                    </span>
                    <span className="pro-list-meta">
                      {mad(s.total_ttc)}
                      {s.status !== "payee" ? ` · ${SALE_STATUS[s.status as keyof typeof SALE_STATUS] ?? s.status}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-muted">Aucune vente enregistrée.</p>
            )}
          </section>
          {d.low.length ? (
            <section className="pro-panel">
              <div className="pro-panel-head">
                <h2 className="pro-h2">À réapprovisionner</h2>
                <Link className="pro-link" to="/pro/admin/ia">
                  Suggestions
                </Link>
              </div>
              <ul className="pro-list">
                {d.low.map((l) => (
                  <li key={l.id}>
                    <span className="pro-list-main">
                      <Link params={{ id: String(l.id) }} to="/pro/admin/stocks/$id">
                        {l.label}
                      </Link>
                    </span>
                    <span className={`pro-list-meta${l.qty <= 0 ? " ax-red" : ""}`}>
                      {l.qty} / seuil {l.min_qty}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="pro-panel">
            <div className="pro-panel-head">
              <h2 className="pro-h2">Alertes</h2>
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
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-muted">Rien pour l'instant.</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
