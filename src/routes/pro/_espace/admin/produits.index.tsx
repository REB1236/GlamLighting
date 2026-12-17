import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";

import { Badge, Empty, Notice, PageHead, Pager, useAction } from "@/components/glam/pro-ui";
import { adminProductsFn, adminProductVisibilityFn } from "@/lib/site/site-admin.functions";
import { searchText } from "@/lib/search-param";
import { SortSelect } from "@/components/glam/admin-ui";
import { PRODUCT_SORTS } from "@/lib/admin/sort-options";

const STATUS: Record<string, [string, string]> = {
  edited: ["Modifié", "en_cours"],
  hidden: ["Masqué", "refuse"],
  new: ["Nouveau", "pending"],
  original: ["En ligne", "active"],
};

export const Route = createFileRoute("/pro/_espace/admin/produits/")({
  validateSearch: z.object({
    brand: z.string().max(40).optional().catch(undefined),
    page: z.coerce.number().int().min(1).optional().catch(undefined),
    q: searchText().optional().catch(undefined),
    sort: z.string().max(20).optional().catch(undefined),
    status: z.enum(["all", "visible", "hidden", "edited", "new"]).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => adminProductsFn({ data: deps }),
  head: () => ({ meta: [{ title: "Produits · Administration | GLAM lighting" }] }),
  component: Products,
});

function Products() {
  const { brands, pages, rows, total } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { act, busy, error } = useAction();
  const href = (p: number) => {
    const sp = new URLSearchParams();
    if (search.q) sp.set("q", search.q);
    if (search.brand) sp.set("brand", search.brand);
    if (search.status) sp.set("status", search.status);
    if (search.sort) sp.set("sort", search.sort);
    if (p > 1) sp.set("page", String(p));
    return `/pro/admin/produits${sp.size ? `?${sp}` : ""}`;
  };
  return (
    <>
      <PageHead kicker="Administration" lead="Modifiez les fiches, les prix, les photos et le stock, ajoutez un produit ou masquez-le du site." title="Produits">
        <button className="pro-btn" onClick={() => navigate({ params: { id: "nouveau" }, to: "/pro/admin/produits/$id" })} type="button">
          Nouveau produit
        </button>
      </PageHead>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <form className="pro-toolbar" method="get">
        <input aria-label="Rechercher" defaultValue={search.q} name="q" placeholder="Nom, référence, collection…" type="search" />
        <select aria-label="Marque" defaultValue={search.brand ?? ""} name="brand">
          <option value="">Toutes les marques</option>
          {brands.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
        <select aria-label="Statut" defaultValue={search.status ?? ""} name="status">
          <option value="">Tous</option>
          <option value="visible">En ligne</option>
          <option value="hidden">Masqués</option>
          <option value="edited">Modifiés</option>
          <option value="new">Ajoutés</option>
        </select>
        <SortSelect options={PRODUCT_SORTS} value={search.sort} />
        <button className="pro-btn-line" type="submit">
          Filtrer
        </button>
      </form>
      <p className="pro-hint" style={{ marginBottom: "1rem" }}>
        {total} produit{total > 1 ? "s" : ""}
      </p>
      {rows.length ? (
        <div className="pro-panel pro-table-wrap" style={{ padding: 0 }}>
          <table className="pro-table" data-nosort="">
            <thead>
              <tr>
                <th />
                <th>Produit</th>
                <th>Prix</th>
                <th className="num">Stock</th>
                <th>Statut</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <span className="pro-thumb">{r.img ? <img alt="" loading="lazy" src={r.img} /> : null}</span>
                  </td>
                  <td>
                    <a className="jx-title" href={`/pro/admin/produits/${r.id}`}>
                      {r.name}
                    </a>
                    <span className="pro-hint">
                      {r.brand} · {r.type}
                      {r.ref ? ` · ${r.ref}` : ""}
                    </span>
                  </td>
                  <td>{r.price ?? <span className="pro-hint">Sur demande</span>}</td>
                  <td className="num">{r.stock ?? "—"}</td>
                  <td>
                    <Badge label={STATUS[r.status][0]} status={STATUS[r.status][1]} />
                  </td>
                  <td>
                    <span className="jx-row">
                      <a className="pro-link" href={`/pro/admin/produits/${r.id}`}>
                        Modifier
                      </a>
                      <button
                        className="pro-link"
                        disabled={busy}
                        onClick={() => act(() => adminProductVisibilityFn({ data: { hidden: r.status !== "hidden", id: r.id } }))}
                        type="button"
                      >
                        {r.status === "hidden" ? "Remettre en ligne" : "Masquer"}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucun produit ne correspond" />
      )}
      <Pager page={search.page ?? 1} pages={pages} to={href} />
    </>
  );
}
