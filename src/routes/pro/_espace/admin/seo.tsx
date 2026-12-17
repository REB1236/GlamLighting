import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { Kpi, ReadOnlyNote } from "@/components/glam/admin-ui";
import { Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { saveSeoFn, seoFn } from "@/lib/admin/marketing.functions";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/seo")({
  loader: () => seoFn(),
  head: () => ({ meta: [{ title: "Référencement · Marketing | GLAM lighting" }] }),
  component: Seo,
});

function Counter({ value, max }: { value: string; max: number }) {
  return <span className={`pro-hint${value.length > max ? " ax-red" : ""}`}>{value.length} / {max} caractères conseillés</span>;
}

function Entry({ label, value, onChange, fallback, ro }: { label: string; value: { title?: string; description?: string }; onChange: (v: { title?: string; description?: string }) => void; fallback?: string; ro: boolean }) {
  return (
    <fieldset className="ax-seo">
      <legend>{label}</legend>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Titre dans Google</span>
        <input disabled={ro} onChange={(e) => onChange({ ...value, title: e.target.value })} placeholder="Laisser vide pour le titre automatique" value={value.title ?? ""} />
        <Counter max={60} value={value.title ?? ""} />
      </label>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Description dans Google</span>
        <textarea disabled={ro} onChange={(e) => onChange({ ...value, description: e.target.value })} placeholder={fallback ?? "Laisser vide pour la description automatique"} rows={2} value={value.description ?? ""} />
        <Counter max={155} value={value.description ?? ""} />
      </label>
      {value.title || value.description ? (
        <div className="ax-serp" aria-hidden="true">
          <span className="ax-serp-title">{value.title || "GLAM lighting"}</span>
          <span className="ax-serp-desc">{(value.description || fallback || "").slice(0, 160)}</span>
        </div>
      ) : null}
    </fieldset>
  );
}

function Seo() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const ro = !can(me.user.role, "marketing", "edit");
  const { act, busy, error } = useAction();
  const [home, setHome] = useState(d.seo.home ?? {});
  const [journal, setJournal] = useState(d.seo.journal ?? {});
  const [brands, setBrands] = useState<Record<string, { title?: string; description?: string }>>(d.seo.brands ?? {});
  const [ok, setOk] = useState(false);
  const missingArticles = d.articles.filter((a) => a.missing);
  return (
    <>
      <PageHead kicker="Marketing & SEO" lead="Ce que Google affiche pour vos pages principales, et les fiches à compléter pour mieux remonter dans les recherches." title="Référencement" />
      <ReadOnlyNote show={ro} />
      <div className="ax-kpis">
        <Kpi label="Fiches produit en ligne" value={d.products} />
        <Kpi label="Fiches à enrichir" note="description courte ou une seule photo" tone={d.incomplete ? "alert" : "ok"} value={d.incomplete} />
        <Kpi label="Articles sans description" to="/pro/admin/journal" value={missingArticles.length} />
      </div>
      <div className="pro-grid-2">
        <section className="pro-panel">
          <h2 className="pro-h2">Pages principales</h2>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {ok ? <Notice tone="ok">Enregistré : Google verra les nouveaux textes à son prochain passage.</Notice> : null}
          <Entry label="Accueil" onChange={setHome} ro={ro} value={home} />
          <Entry label="Journal" onChange={setJournal} ro={ro} value={journal} />
          {d.brands.map((b) => (
            <Entry
              fallback={b.intro}
              key={b.slug}
              label={`Page ${b.name}`}
              onChange={(v) => setBrands((x) => ({ ...x, [b.slug]: v }))}
              ro={ro}
              value={brands[b.slug] ?? {}}
            />
          ))}
          {!ro ? (
            <div className="pro-form-actions">
              <button
                className="pro-btn"
                disabled={busy}
                onClick={async () => {
                  setOk(false);
                  const r = await act(() => saveSeoFn({ data: { brands, home, journal } }));
                  if (r) setOk(true);
                }}
                type="button"
              >
                Enregistrer
              </button>
            </div>
          ) : null}
        </section>
        <div>
          <section className="pro-panel">
            <h2 className="pro-h2">Fiches produit par marque</h2>
            <div className="pro-table-wrap" style={{ border: 0 }}>
              <table className="pro-table">
                <thead>
                  <tr>
                    <th>Marque</th>
                    <th className="num">Produits</th>
                    <th className="num">Description courte</th>
                    <th className="num">Une seule photo</th>
                  </tr>
                </thead>
                <tbody>
                  {d.byBrand.map((b) => (
                    <tr key={b.slug}>
                      <td>
                        <a href={`/pro/admin/produits?brand=${b.slug}`}>{b.name}</a>
                      </td>
                      <td className="num">{b.total}</td>
                      <td className={`num${b.noDesc ? " ax-brass" : ""}`}>{b.noDesc}</td>
                      <td className={`num${b.onePhoto ? " ax-brass" : ""}`}>{b.onePhoto}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {d.examples.length ? (
              <>
                <h3 className="pro-h3" style={{ marginTop: "1.25rem" }}>
                  À compléter en priorité
                </h3>
                <ul className="pro-list">
                  {d.examples.map((p) => (
                    <li key={p.id}>
                      <span className="pro-list-main">
                        <Link params={{ id: String(p.id) }} to="/pro/admin/produits/$id">
                          {p.name}
                        </Link>
                        <span className="pro-list-meta">
                          {p.brand} · {p.issues.join(", ")}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </section>
          {missingArticles.length ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Articles du journal sans description</h2>
              <ul className="pro-list">
                {missingArticles.map((a) => (
                  <li key={a.id}>
                    <span className="pro-list-main">
                      <a href={`/pro/admin/journal/${a.id}`}>{a.title}</a>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
