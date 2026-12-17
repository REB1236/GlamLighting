import { createFileRoute, notFound } from "@tanstack/react-router";

import { Img, JournalPage, Masthead, Newsletter } from "@/components/journal/journal-ui";
import { journalDossierFn } from "@/lib/journal/journal.functions";
import { smallOf } from "@/lib/journal/types";
import { pageTitle, seo } from "@/lib/seo";

export const Route = createFileRoute("/journal/dossier/$slug")({
  loader: async ({ params }) => {
    const d = await journalDossierFn({ data: { slug: params.slug } });
    if (!d) throw notFound();
    return d;
  },
  head: ({ loaderData: d }) =>
    d
      ? seo({
          description: d.dossier.description ?? d.dossier.title,
          image: d.dossier.cover ?? null,
          path: `/journal/dossier/${d.dossier.slug}`,
          title: pageTitle(`${d.dossier.title} · Dossier`, "Journal GLAM lighting"),
        })
      : {},
  component: DossierPage,
});

function DossierPage() {
  const { categories, dossier, others } = Route.useLoaderData();
  return (
    <JournalPage>
      <section className="j-dossier-hero">
        <Img alt="" eager sizes="100vw" src={dossier.cover} />
        <div>
          <p className="j-kicker j-kicker-nuit">
            {dossier.kicker ?? "Dossier"} · {dossier.articles.length} article{dossier.articles.length > 1 ? "s" : ""}
          </p>
          <h1>{dossier.title}</h1>
          {dossier.description ? <p>{dossier.description}</p> : null}
        </div>
      </section>
      <section aria-label="Articles du dossier" className="j-section" style={{ paddingTop: "clamp(4rem, 7vw, 6rem)" }}>
        {dossier.articles.length ? (
          <ol className="j-chapters">
            {dossier.articles.map((a) => (
              <li className="j-reveal" key={a.id}>
                <a href={`/journal/${a.slug}`}>
                  <span>
                    <span className="j-kicker">{a.categoryName}</span>
                    <h2>{a.title}</h2>
                    {a.subtitle ? <p>{a.subtitle}</p> : null}
                  </span>
                  {a.cover ? <img alt="" decoding="async" loading="lazy" src={smallOf(a.cover)} /> : null}
                </a>
              </li>
            ))}
          </ol>
        ) : (
          <p className="j-empty">Les articles de ce dossier sont en préparation.</p>
        )}
      </section>
      {others.length ? (
        <section aria-labelledby="j-others" className="j-section">
          <div className="j-section-head">
            <h2 id="j-others">Autres dossiers</h2>
          </div>
          <ul className="j-index">
            {others.map((o, i) => (
              <li key={o.id}>
                <a href={`/journal/dossier/${o.slug}`}>
                  <span className="j-index-n">{String(i + 1).padStart(2, "0")}</span>
                  <span className="j-index-name">{o.title}</span>
                  <span className="j-index-desc">{o.description}</span>
                  <span className="j-index-count">Dossier</span>
                  {o.cover ? <img alt="" className="j-index-thumb" loading="lazy" src={smallOf(o.cover)} /> : null}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <Masthead categories={categories} compact />
      <Newsletter source={`dossier:${dossier.slug}`} />
    </JournalPage>
  );
}
