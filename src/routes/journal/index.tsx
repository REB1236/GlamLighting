import { createFileRoute } from "@tanstack/react-router";

import { StructuredData } from "@/components/StructuredData";
import { ArticleCard, Img, JournalPage, jsonLd, Masthead, Newsletter } from "@/components/journal/journal-ui";
import { journalHomeFn } from "@/lib/journal/journal.functions";
import { PARTNERS } from "@/lib/journal/partners";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/journal/")({
  loader: () => journalHomeFn(),
  head: ({ loaderData }) => {
    const title = loaderData?.seo?.title || "Inspiration & Journal | GLAM lighting";
    const description =
      loaderData?.seo?.description ||
      "Le magazine de GLAM lighting : architecture intérieure, art de la lumière, designers, matières et projets. Inspirations et coulisses des grandes maisons du luminaire.";
    return seo({ description, image: loaderData?.cover?.cover ?? null, path: "/journal", title });
  },
  component: JournalHome,
});

function JournalHome() {
  const { categories, cover, dossiers, latest, projects } = Route.useLoaderData();
  const [lead, ...others] = latest;
  const side = others.slice(0, 2);
  const row = others.slice(2, 5);
  const project = projects[0];
  return (
    <JournalPage>
      <StructuredData
        json={jsonLd({
          "@context": "https://schema.org",
          "@type": "Blog",
          name: "Inspiration & Journal",
          publisher: { "@type": "Organization", name: "GLAM lighting" },
        })}
      />
      <Masthead categories={categories} h1 />

      {cover ? (
        <a className="j-cover" href={`/journal/${cover.slug}`}>
          <Img alt={cover.coverAlt ?? cover.title} eager sizes="100vw" src={cover.cover} />
          <span className="j-cover-copy">
            <span className="j-cover-label">
              <span>À la une</span>
              <span className="j-kicker j-kicker-nuit">{cover.categoryName}</span>
            </span>
            <h2>{cover.title}</h2>
            {cover.subtitle ? <p>{cover.subtitle}</p> : null}
            <span className="j-link">Lire l'article</span>
          </span>
        </a>
      ) : null}

      <section aria-label="Édito" className="j-edito">
        <div className="j-reveal">
          <p className="j-kicker">L'édito</p>
        </div>
        <div className="j-reveal">
          <p>
            La lumière ne se contente pas d'éclairer : elle dessine les volumes, révèle les matières et donne le ton d'un lieu. Ce journal raconte les
            maisons qui la façonnent, les créateurs qui la dessinent et les espaces qu'elle transforme.
          </p>
        </div>
      </section>

      {lead ? (
        <section aria-labelledby="j-latest" className="j-section">
          <div className="j-section-head j-reveal">
            <h2 id="j-latest">Derniers articles</h2>
          </div>
          <div className="j-latest">
            <ArticleCard a={lead} size="lg" />
            <div>
              {side.map((a) => (
                <ArticleCard a={a} key={a.id} size="sm" />
              ))}
            </div>
            {row.length ? (
              <div className="j-latest-row">
                {row.map((a) => (
                  <ArticleCard a={a} key={a.id} showExcerpt={false} size="row" />
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="j-rubriques" className="j-section">
        <div className="j-section-head j-reveal">
          <h2 id="j-rubriques">Les rubriques</h2>
        </div>
        <ul className="j-index">
          {categories.map((c, i) => (
            <li className="j-reveal" key={c.slug}>
              <a href={`/journal/rubrique/${c.slug}`}>
                <span className="j-index-n">{String(i + 1).padStart(2, "0")}</span>
                <span className="j-index-name">{c.name}</span>
                <span className="j-index-desc">{c.description}</span>
                <span className="j-index-count">
                  {c.count} article{c.count > 1 ? "s" : ""}
                </span>
                {c.cover ? <Img alt="" className="j-index-thumb" sizes="13rem" src={c.cover} /> : null}
              </a>
            </li>
          ))}
        </ul>
      </section>

      {dossiers.length ? (
        <section aria-labelledby="j-dossiers" className="j-dark">
          <div className="j-dossiers">
            <div className="j-section-head j-reveal">
              <h2 id="j-dossiers">Dossiers thématiques</h2>
            </div>
            {dossiers.map((d) => (
              <article className="j-dossier j-reveal" key={d.id}>
                <a aria-hidden="true" className="j-dossier-media" href={`/journal/dossier/${d.slug}`} tabIndex={-1}>
                  <Img alt="" sizes="(max-width: 860px) 100vw, 50vw" src={d.cover} />
                </a>
                <div>
                  <p className="j-kicker j-kicker-nuit">
                    {d.kicker ?? "Dossier"} · {d.articles.length} article{d.articles.length > 1 ? "s" : ""}
                  </p>
                  <h3>
                    <a href={`/journal/dossier/${d.slug}`}>{d.title}</a>
                  </h3>
                  {d.description ? <p>{d.description}</p> : null}
                  <ol>
                    {d.articles.map((a) => (
                      <li key={a.id}>
                        <a href={`/journal/${a.slug}`}>{a.title}</a>
                      </li>
                    ))}
                  </ol>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {project ? (
        <section aria-labelledby="j-projects" className="j-section" style={{ paddingTop: "clamp(5rem, 9vw, 8rem)" }}>
          <div className="j-section-head j-reveal">
            <h2 id="j-projects">Projets remarquables</h2>
            <a className="j-link" href="/journal/rubrique/projects-places">
              Projects &amp; Places
            </a>
          </div>
          <a className="j-project j-reveal" href={`/journal/${project.slug}`}>
            <span className="j-project-media">
              <Img alt={project.coverAlt ?? project.title} sizes="(max-width: 860px) 100vw, 60vw" src={project.cover} />
            </span>
            <span>
              <span className="j-kicker">{project.categoryName}</span>
              <h3>{project.title}</h3>
              {project.excerpt ? <p>{project.excerpt}</p> : null}
              <span className="j-link">Découvrir le projet</span>
            </span>
          </a>
          {projects.length > 1 ? (
            <div className="j-projects-more">
              {projects.slice(1).map((a) => (
                <ArticleCard a={a} key={a.id} size="sm" />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby="j-maisons" className="j-section">
        <div className="j-section-head j-reveal">
          <h2 id="j-maisons">Designers &amp; maisons partenaires</h2>
          <a className="j-link" href="/journal/rubrique/design-designers">
            Design &amp; Designers
          </a>
        </div>
        <div className="j-partners">
          {PARTNERS.map((b) => (
            <a className="j-partner j-reveal" href={`/marques/${b.slug}`} key={b.slug}>
              <span className="j-partner-media">
                <img alt="" decoding="async" loading="lazy" src={b.image} />
              </span>
              <span className="j-partner-origin">{b.origin}</span>
              <span className="j-partner-name">{b.name}</span>
              <span className="j-partner-line">{b.line}</span>
            </a>
          ))}
        </div>
      </section>

      <Newsletter source="journal" />
    </JournalPage>
  );
}
