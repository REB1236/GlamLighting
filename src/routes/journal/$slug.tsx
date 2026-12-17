import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";

import { MAIL_RDV, ProductCard } from "@/components/glam/chrome";
import { StructuredData } from "@/components/StructuredData";
import { ArticleCard, Blocks, Img, JournalPage, jsonLd, Newsletter, Share, track } from "@/components/journal/journal-ui";
import { journalArticleFn } from "@/lib/journal/journal.functions";
import { longDate } from "@/lib/journal/types";
import { pageTitle, seo } from "@/lib/seo";

export const Route = createFileRoute("/journal/$slug")({
  validateSearch: z.object({ apercu: z.coerce.number().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ preview: search.apercu === 1 }),
  loader: async ({ params, deps }) => {
    const a = await journalArticleFn({ data: { preview: deps.preview, slug: params.slug } });
    if (!a) throw notFound();
    return a;
  },
  head: ({ loaderData: a }) => {
    if (!a) return {};
    const title = a.seoTitle || a.title;
    const desc = a.seoDescription || a.excerpt || a.subtitle || title;
    const base = seo({
      description: desc,
      image: a.ogImage || a.cover,
      noindex: Boolean(a.preview),
      path: `/journal/${a.slug}`,
      title: pageTitle(title, "Journal GLAM lighting"),
      type: "article",
    });
    return {
      ...base,
      meta: [
        ...base.meta,
        ...(a.publishAt ? [{ content: `${a.publishAt.replace(" ", "T")}Z`, property: "article:published_time" }] : []),
        { content: a.categoryName, property: "article:section" },
      ],
    };
  },
  component: ArticlePage,
});

function Progress() {
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = document.documentElement;
        const max = h.scrollHeight - h.clientHeight;
        setP(max > 0 ? Math.min(1, h.scrollTop / max) : 0);
      });
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return <div aria-hidden="true" className="j-progress" style={{ transform: `scaleX(${p})`, width: "100%" }} />;
}

function ArticlePage() {
  const a = Route.useLoaderData();
  const [url, setUrl] = useState(`/journal/${a.slug}`);
  useEffect(() => {
    setUrl(`${window.location.origin}/journal/${a.slug}`);
    if (a.preview) return;
    const key = `j-view-${a.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* private browsing */
    }
    track(a.id, "view");
  }, [a.id, a.slug, a.preview]);

  const onProduct = (id: number) => track(a.id, "product", id);
  const names = a.products.map((p) => `${p.name} (${p.brand})`).join(", ");
  const inquiry = `mailto:contact@glamlighting.ma?subject=${encodeURIComponent(`Demande de conseil · ${a.title}`)}&body=${encodeURIComponent(
    `Bonjour,\n\nJ'ai lu l'article « ${a.title} » sur le journal GLAM lighting et je souhaite être conseillé${names ? ` sur : ${names}` : ""}.\n\nMerci.`,
  )}`;

  const head = (
    <div className="j-head">
      <a className="j-kicker" href={`/journal/rubrique/${a.category}`}>
        {a.categoryName}
      </a>
      <h1>{a.title}</h1>
      {a.subtitle ? <p className="j-sub">{a.subtitle}</p> : null}
      <p className="j-byline j-meta">
        {a.author ? <span>Par {a.author}</span> : null}
        <span>
          <time dateTime={a.publishAt?.slice(0, 10)}>{longDate(a.publishAt)}</time>
        </span>
        <span>{a.minutes} min de lecture</span>
      </p>
    </div>
  );

  return (
    <JournalPage>
      <Progress />
      <StructuredData
        json={jsonLd({
          "@context": "https://schema.org",
          "@type": "Article",
          articleSection: a.categoryName,
          author: { "@type": "Organization", name: a.author ?? "GLAM lighting" },
          dateModified: `${a.updatedAt.replace(" ", "T")}Z`,
          datePublished: a.publishAt ? `${a.publishAt.replace(" ", "T")}Z` : undefined,
          description: a.seoDescription || a.excerpt,
          headline: a.title,
          image: a.cover ? [a.cover] : undefined,
          mainEntityOfPage: `/journal/${a.slug}`,
          publisher: { "@type": "Organization", name: "GLAM lighting" },
        })}
      />
      <StructuredData
        json={jsonLd({
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", item: "/journal", name: "Journal", position: 1 },
            { "@type": "ListItem", item: `/journal/rubrique/${a.category}`, name: a.categoryName, position: 2 },
            { "@type": "ListItem", name: a.title, position: 3 },
          ],
        })}
      />
      {a.preview ? <p className="j-preview">Aperçu : cet article n'est pas encore visible du public.</p> : null}

      <article>
        {a.layout === "split" ? (
          <header className="j-split">
            {head}
            <figure className="j-split-media">
              <Img alt={a.coverAlt ?? a.title} eager sizes="(max-width: 860px) 100vw, 50vw" src={a.cover} />
              {a.coverCredit ? <figcaption>{a.coverCredit}</figcaption> : null}
            </figure>
          </header>
        ) : (
          <header>
            {head}
            {a.cover ? (
              <figure>
                <div className="j-hero-full">
                  <Img alt={a.coverAlt ?? a.title} eager sizes="100vw" src={a.cover} />
                </div>
                {a.coverCredit ? <figcaption className="j-credit">{a.coverCredit}</figcaption> : null}
              </figure>
            ) : null}
          </header>
        )}

        <div className="j-body">
          {a.excerpt ? <p className="j-lede">{a.excerpt}</p> : null}
          <Blocks body={a.body} cards={a.inline} onProduct={onProduct} />
        </div>
      </article>

      {a.products.length ? (
        <section aria-labelledby="j-featured" className="j-shop">
          <div className="j-shop-in">
            <p className="j-kicker j-kicker-nuit">Products featured in this story</p>
            <h2 id="j-featured">Les pièces de cet article</h2>
            <div className="glam-grid">
              {a.products.map((p) => (
                <div key={p.id} onClickCapture={() => onProduct(p.id)}>
                  <ProductCard p={p} />
                </div>
              ))}
            </div>
            <div className="j-shop-cta">
              <a className="j-btn j-btn-solid" href={inquiry} onClick={() => track(a.id, "inquiry")}>
                Demander un conseil sur ces pièces
              </a>
              <a className="j-btn" href={MAIL_RDV} onClick={() => track(a.id, "inquiry")}>
                Prendre rendez-vous au showroom
              </a>
              <a className="j-btn" href="/pro" onClick={() => track(a.id, "inquiry")}>
                Architectes et décorateurs : espace pro
              </a>
            </div>
          </div>
        </section>
      ) : null}

      <div className="j-after" style={{ paddingTop: "clamp(3rem, 6vw, 4.5rem)" }}>
        <div className="j-after-row">
          <span className="j-meta">
            {a.categoryName} · {longDate(a.publishAt)}
          </span>
          <Share articleId={a.id} image={a.cover} title={a.title} url={url} />
        </div>
        {a.dossier ? (
          <a className="j-in-dossier" href={`/journal/dossier/${a.dossier.slug}`}>
            <span className="j-kicker">Cet article fait partie du dossier</span>
            <strong>{a.dossier.title}</strong>
          </a>
        ) : null}
        {a.author ? (
          <div className="j-author">
            <p className="j-kicker">{a.authorRole ?? "Auteur"}</p>
            <p className="j-author-name">{a.author}</p>
            {a.authorBio ? <p>{a.authorBio}</p> : null}
          </div>
        ) : null}
      </div>

      {a.related.length ? (
        <section aria-labelledby="j-related" className="j-section">
          <div className="j-section-head j-reveal">
            <h2 id="j-related">À lire aussi</h2>
            <a className="j-link" href="/journal">
              Tout le journal
            </a>
          </div>
          <div className="j-related">
            {a.related.map((r) => (
              <ArticleCard a={r} key={r.id} size="sm" />
            ))}
          </div>
        </section>
      ) : null}

      <Newsletter source={`article:${a.slug}`} />
    </JournalPage>
  );
}
