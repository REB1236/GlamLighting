import { createFileRoute, Link } from "@tanstack/react-router";

import { fmtDate, PageHead } from "@/components/glam/pro-ui";
import { conditionsFn } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/conditions")({
  loader: () => conditionsFn(),
  head: () => ({ meta: [{ title: "Conditions · Espace pro | GLAM lighting" }] }),
  component: Conditions,
});

function Conditions() {
  const d = Route.useLoaderData();
  return (
    <>
      <PageHead kicker="Programme partenaires" lead="Vos conditions sont personnelles et confidentielles. Elles sont fixées avec votre conseiller." title="Mes conditions" />
      <div className="pro-grid-2">
        <section className="pro-panel">
          <p className="pro-kicker">Votre statut</p>
          <h2 className="pro-title" style={{ fontSize: "2.4rem" }}>{d.tier?.name ?? "Glam Partner"}</h2>
          <dl className="pro-specs" style={{ marginTop: "1.5rem" }}>
            <div>
              <dt>Remise sur les prix publics</dt>
              <dd>{d.discount ? `${String(d.discount).replace(".", ",")} %` : "Selon devis"}</dd>
            </div>
            <div>
              <dt>Conditions de paiement</dt>
              <dd>{d.payment ?? "Selon accord avec votre conseiller"}</dd>
            </div>
            <div>
              <dt>Conditions par projet</dt>
              <dd>Négociées projet par projet, indiquées sur chaque devis.</dd>
            </div>
          </dl>
          {d.note ? <p style={{ marginTop: "1.25rem", whiteSpace: "pre-line" }}>{d.note}</p> : null}
          {d.tier?.perks ? (
            <>
              <h3 className="pro-h3" style={{ marginTop: "1.75rem" }}>
                Vos avantages
              </h3>
              <p style={{ margin: 0, whiteSpace: "pre-line", lineHeight: 1.7 }}>{d.tier.perks}</p>
            </>
          ) : null}
        </section>
        <aside>
          <section className="pro-panel">
            <h2 className="pro-h2">Offres en cours</h2>
            {d.offers.length ? (
              <ul className="pro-list">
                {d.offers.map((o) => (
                  <li key={o.id}>
                    <span className="pro-list-main">
                      <span className="pro-list-title">{o.title}</span>
                      {o.body ? <span className="pro-small">{o.body}</span> : null}
                      {o.ends_at ? <span className="pro-list-meta">Jusqu'au {fmtDate(o.ends_at)}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-muted" style={{ margin: 0 }}>Aucune offre en ce moment. Les nouveautés vous sont présentées en avant-première par votre conseiller.</p>
            )}
          </section>
          <section className="pro-panel">
            <h2 className="pro-h2">Les trois niveaux</h2>
            <ul className="pro-list">
              {d.tiers.map((t) => (
                <li key={t.slug}>
                  <span className="pro-list-main">
                    <span className="pro-list-title">
                      {t.name}
                      {t.slug === d.tier?.slug ? " · votre niveau" : ""}
                    </span>
                    {t.perks ? <span className="pro-list-meta" style={{ whiteSpace: "pre-line" }}>{t.perks}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
            <p className="pro-small pro-muted">
              Le niveau évolue avec le volume de projets. <Link className="pro-link" to="/pro/services">Parlez-en à votre conseiller</Link>.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
