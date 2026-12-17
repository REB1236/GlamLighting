import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";

import { ArticleCard, Img, JournalPage, Masthead, Newsletter } from "@/components/journal/journal-ui";
import { journalCategoryFn } from "@/lib/journal/journal.functions";
import { pageTitle, seo } from "@/lib/seo";

export const Route = createFileRoute("/journal/rubrique/$slug")({
  validateSearch: z.object({ page: z.coerce.number().int().min(1).optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({ params, deps }) => {
    const d = await journalCategoryFn({ data: { page: deps.page, slug: params.slug } });
    if (!d) throw notFound();
    return d;
  },
  head: ({ loaderData: d }) =>
    d
      ? seo({
          description: d.category.description ?? `${d.category.name}, une rubrique du journal GLAM lighting.`,
          image: d.category.cover ?? null,
          path: `/journal/rubrique/${d.category.slug}${d.page > 1 ? `?page=${d.page}` : ""}`,
          title: pageTitle(`${d.category.name} · Journal`, "Inspiration & Journal | GLAM lighting"),
        })
      : {},
  component: CategoryPage,
});

function CategoryPage() {
  const { articles, categories, category, page, pages } = Route.useLoaderData();
  return (
    <JournalPage>
      <Masthead categories={categories} compact current={category.slug} />
      <section className="j-cat-hero">
        <div className="j-reveal">
          <p className="j-kicker">{category.kicker ?? "Rubrique"}</p>
          <h1>{category.name}</h1>
          {category.description ? <p>{category.description}</p> : null}
        </div>
        {category.cover ? (
          <div className="j-cat-hero-media j-reveal">
            <Img alt="" eager sizes="(max-width: 860px) 100vw, 45vw" src={category.cover} />
          </div>
        ) : null}
      </section>
      <section aria-label={`Articles ${category.name}`} className="j-section">
        {articles.length ? (
          <div className="j-list">
            {articles.map((a, i) => (
              <ArticleCard a={a} key={a.id} size={i === 0 ? "lg" : "md"} />
            ))}
          </div>
        ) : (
          <p className="j-empty">Les premiers articles de cette rubrique sont en préparation.</p>
        )}
        {pages > 1 ? (
          <nav aria-label="Pages" className="j-pager">
            {page > 1 ? <a href={`/journal/rubrique/${category.slug}?page=${page - 1}`}>Page précédente</a> : null}
            <span className="j-meta">
              {page} / {pages}
            </span>
            {page < pages ? <a href={`/journal/rubrique/${category.slug}?page=${page + 1}`}>Page suivante</a> : null}
          </nav>
        ) : null}
      </section>
      <Newsletter source={`rubrique:${category.slug}`} />
    </JournalPage>
  );
}
