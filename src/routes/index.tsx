import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";

import { GlamFooter, GlamHeader, ProductCard } from "@/components/glam/chrome";
import { ScrollScrub } from "@/components/scroll-scrub/scroll-scrub";
import { getHome } from "@/lib/catalog.functions";
import { longDate, smallOf } from "@/lib/journal/types";
import { organizationLd, seo, webPageLd, websiteLd } from "@/lib/seo";
import { telHref } from "@/lib/site/content";
import { scenesFromContent, scrollScrubTheme } from "@/scroll-scrub-scenes";

export const Route = createFileRoute("/")({
  loader: () => getHome(),
  head: ({ loaderData }) => {
    // Opens with what people search for ("luminaire rabat", "luminaire rabat agdal"), validated by the manager in Dec. 2026.
    const title = loaderData?.seo?.title || "Luminaires à Rabat, showroom à Agdal | GLAM lighting";
    const description =
      loaderData?.seo?.description ||
      "Showroom de luminaires à Agdal, Rabat : suspensions, lustres, appliques et lampadaires Masiero, Slamp, Eglo… Ouvert du lundi au samedi, 9h30–19h.";
    const c = loaderData?.content;
    return seo({
      description,
      jsonLd: [
        ...(c ? [organizationLd({ address: c.address, email: c.email, phone: c.phone })] : []),
        websiteLd(),
        webPageLd({ description, name: title, path: "/" }),
      ],
      path: "/",
      title,
    });
  },
  component: Index,
});

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

function Index() {
  const { articles, brands, content: c, counts, featured } = Route.useLoaderData();
  const scenes = useMemo(() => scenesFromContent(c.scenes), [c.scenes]);
  const addressLines = c.address.split("\n");
  return (
    <div className="glam">
      <GlamHeader />
      <main id="contenu">
        <ScrollScrub scenes={scenes} theme={scrollScrubTheme} />

        <section className="glam-brands" id="marques">
          <div className="glam-section-head">
            <p className="glam-eyebrow">{c.brandsEyebrow}</p>
            <h2 className="glam-h2">{c.brandsTitle}</h2>
          </div>
          <ul className="glam-brand-grid">
            {brands.map((b) => (
              <li key={b.slug}>
                <a className="glam-brand-card" href={`/marques/${b.slug}`}>
                  <span className="glam-brand-card-media">
                    <img alt={b.heroAlt || `Luminaire ${b.name}`} loading="lazy" src={b.card} />
                  </span>
                  <span className="glam-brand-name">{b.name}</span>
                  <span className="glam-brand-meta">
                    {b.origin} · {b.pricing} · {counts[b.slug] ?? 0} pièces
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {featured.length ? (
          <section className="glam-selection" id="selection">
            <div className="glam-section-head">
              <h2 className="glam-h2">{c.selectionTitle}</h2>
              <a className="glam-cta-catalogue" href="#marques">
                Toutes les marques <span aria-hidden="true">→</span>
              </a>
            </div>
            <div className="glam-grid">
              {featured.map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>
          </section>
        ) : null}

        {articles.length ? (
          <section className="glam-selection glam-home-journal" id="journal">
            <div className="glam-section-head">
              <h2 className="glam-h2">{c.journalTitle}</h2>
              <a className="glam-cta-catalogue" href="/journal">
                Tout le journal <span aria-hidden="true">→</span>
              </a>
            </div>
            <div className="glam-home-journal-grid">
              {articles.map((a) => (
                <a className="glam-home-article" href={`/journal/${a.slug}`} key={a.id}>
                  <span className="glam-home-article-media">
                    {a.cover ? <img alt={a.coverAlt ?? a.title} loading="lazy" src={smallOf(a.cover)} /> : null}
                  </span>
                  <span className="glam-eyebrow">{a.categoryName}</span>
                  <span className="glam-home-article-title">{a.title}</span>
                  <span className="glam-brand-meta">
                    {longDate(a.publishAt)} · {a.minutes} min de lecture
                  </span>
                </a>
              ))}
            </div>
          </section>
        ) : null}

        <section className="glam-services" id="services">
          <div className="glam-services-head">
            <h2 className="glam-h2">{c.servicesTitle}</h2>
          </div>
          <ol className="glam-services-grid">
            {c.services.map((s, i) => (
              <li key={i}>
                <span className="glam-service-n">{ROMAN[i] ?? i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="glam-pros" id="architectes">
          <img alt={c.prosImageAlt} className="glam-pros-bg" loading="lazy" src={c.prosImage} />
          <div className="glam-pros-copy">
            <p className="glam-eyebrow glam-eyebrow-nuit">{c.prosEyebrow}</p>
            <h2 className="glam-h2">{c.prosTitle}</h2>
            <p>{c.prosText}</p>
            <a className="glam-cta-pro" href="/pro/inscription">
              Ouvrir un compte professionnel
            </a>
            <p className="glam-pros-login">
              <a href="/professionnels">Notre offre pour les professionnels</a> · Déjà partenaire ? <a href="/pro/connexion">Accéder à l'espace pro</a>
            </p>
            {c.prosCredit ? <p className="glam-credit">{c.prosCredit}</p> : null}
          </div>
        </section>

        <section className="glam-showroom" id="showroom">
          <div>
            <p className="glam-eyebrow">{c.showroomEyebrow}</p>
            <h2 className="glam-h2">{c.showroomTitle}</h2>
          </div>
          <dl className="glam-showroom-details">
            <div>
              <dt>Adresse</dt>
              <dd>
                {addressLines.map((l, i) => (
                  <span key={i}>
                    {l}
                    <br />
                  </span>
                ))}
                {c.mapsUrl ? (
                  <a href={c.mapsUrl} rel="noreferrer" target="_blank">
                    Voir l'itinéraire
                  </a>
                ) : null}
              </dd>
            </div>
            <div>
              <dt>Horaires</dt>
              <dd>{c.hours}</dd>
            </div>
            <div>
              <dt>Contact</dt>
              <dd>
                {c.phone ? (
                  <>
                    <a className="glam-cta-tel" href={telHref(c.phone)}>
                      Appeler le showroom
                    </a>
                    <br />
                    {c.phone}
                    <br />
                  </>
                ) : null}
                {c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : null}
              </dd>
            </div>
          </dl>
        </section>
      </main>
      <GlamFooter />
    </div>
  );
}
