import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";

import { Badge, Empty, fmtDate, formValues, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { adminJournalCreateFn, adminJournalListFn } from "@/lib/journal/journal-admin.functions";
import { smallOf } from "@/lib/journal/types";
import { JournalTabs } from "@/components/journal/journal-editor";
import { searchText } from "@/lib/search-param";

export const Route = createFileRoute("/pro/_espace/admin/journal/")({
  validateSearch: z.object({
    category: z.string().max(60).optional().catch(undefined),
    q: searchText().optional().catch(undefined),
    status: z.string().max(20).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => adminJournalListFn({ data: deps }),
  head: () => ({ meta: [{ title: "Journal · Administration | GLAM lighting" }] }),
  component: JournalAdmin,
});

function JournalAdmin() {
  const { articles, categories } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { act, busy, error } = useAction();

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    const r = await act(() => adminJournalCreateFn({ data: { title: v.title ?? "" } }), { refresh: false });
    if (r) await navigate({ params: { id: String(r.id) }, to: "/pro/admin/journal/$id" });
  }

  return (
    <>
      <PageHead kicker="Administration" lead="Rédigez, programmez et suivez les articles du magazine Inspiration & Journal." title="Journal" />
      <JournalTabs current="articles" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <form className="pro-toolbar" onSubmit={create}>
        <input aria-label="Titre du nouvel article" name="title" placeholder="Titre du nouvel article" required />
        <button className="pro-btn" disabled={busy} type="submit">
          Nouvel article
        </button>
      </form>
      <form className="pro-toolbar" method="get">
        <input aria-label="Rechercher" defaultValue={search.q} name="q" placeholder="Rechercher un article" type="search" />
        <select aria-label="Rubrique" defaultValue={search.category ?? ""} name="category">
          <option value="">Toutes les rubriques</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        <select aria-label="Statut" defaultValue={search.status ?? ""} name="status">
          <option value="">Tous les statuts</option>
          <option value="published">Publiés</option>
          <option value="scheduled">Programmés</option>
          <option value="draft">Brouillons</option>
        </select>
        <button className="pro-btn-line" type="submit">
          Filtrer
        </button>
      </form>
      {articles.length ? (
        <div className="pro-panel pro-table-wrap" style={{ padding: 0 }}>
          <table className="pro-table">
            <thead>
              <tr>
                <th />
                <th>Article</th>
                <th>Statut</th>
                <th>Date</th>
                <th className="num">Lectures</th>
                <th className="num">Clics produits</th>
                <th className="num">Partages</th>
                <th className="num">Demandes</th>
              </tr>
            </thead>
            <tbody>
              {articles.map((a) => {
                const status = a.status === "draft" ? "draft" : a.scheduled ? "scheduled" : "published";
                return (
                  <tr key={a.id}>
                    <td>{a.cover ? <img alt="" className="jx-thumb" src={smallOf(a.cover)} /> : <span className="jx-thumb" />}</td>
                    <td>
                      <a className="jx-title" href={`/pro/admin/journal/${a.id}`}>
                        {a.title}
                      </a>
                      <span className="pro-hint">
                        {a.category_name}
                        {a.featured ? " · À la une" : ""}
                        {a.author ? ` · ${a.author}` : ""}
                      </span>
                    </td>
                    <td>
                      <Badge
                        label={status === "draft" ? "Brouillon" : status === "scheduled" ? "Programmé" : "Publié"}
                        status={status === "draft" ? "pending" : status === "scheduled" ? "en_cours" : "active"}
                      />
                    </td>
                    <td>{fmtDate(a.publish_at ?? a.updated_at)}</td>
                    <td className="num">{a.views}</td>
                    <td className="num">{a.clicks}</td>
                    <td className="num">{a.shares}</td>
                    <td className="num">{a.inquiries}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucun article">Créez votre premier article avec le champ ci-dessus.</Empty>
      )}
    </>
  );
}
