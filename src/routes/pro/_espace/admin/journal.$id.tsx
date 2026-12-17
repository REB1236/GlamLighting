import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";

import { errorText, Notice, PageHead } from "@/components/glam/pro-ui";
import { BlocksEditor, ImageField, JournalTabs, ProductPicker, type ProductLite } from "@/components/journal/journal-editor";
import { adminJournalDeleteFn, adminJournalGetFn, adminJournalSaveFn } from "@/lib/journal/journal-admin.functions";
import { type JBlock, readingMinutes, slugify } from "@/lib/journal/types";

export const Route = createFileRoute("/pro/_espace/admin/journal/$id")({
  loader: ({ params }) => adminJournalGetFn({ data: { id: Number(params.id) } }),
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.article.title ?? "Article"} · Journal | GLAM lighting` }] }),
  component: Editor,
});

/** "2026-11-20 09:00:00" (UTC) → value for <input type="datetime-local"> in the browser's time zone. */
function toLocalInput(v: string | null) {
  if (!v) return "";
  const d = new Date(`${v.replace(" ", "T")}Z`);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function Count({ v, max }: { v: string; max: number }) {
  return <span className={`jx-count${v.length > max ? " jx-count-over" : ""}`}>{v.length} / {max}</span>;
}

function Editor() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const a0 = data.article;
  const [f, setF] = useState(() => ({
    author_id: a0.author_id,
    body: a0.body as JBlock[],
    category: a0.category,
    cover: a0.cover ?? "",
    cover_alt: a0.cover_alt ?? "",
    cover_credit: a0.cover_credit ?? "",
    dossier_id: a0.dossier_id,
    excerpt: a0.excerpt ?? "",
    featured: !!a0.featured,
    layout: (a0.layout === "split" ? "split" : "full") as "full" | "split",
    og_image: a0.og_image ?? "",
    products: a0.products,
    publish_at: "",
    seo_description: a0.seo_description ?? "",
    seo_title: a0.seo_title ?? "",
    slug: a0.slug,
    status: a0.status as "draft" | "published",
    subtitle: a0.subtitle ?? "",
    title: a0.title,
  }));
  const [known, setKnown] = useState<Record<number, ProductLite | null>>(data.products as Record<number, ProductLite | null>);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [slugTouched, setSlugTouched] = useState(a0.status === "published");

  useEffect(() => setF((x) => ({ ...x, publish_at: toLocalInput(a0.publish_at) })), [a0.publish_at]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const up = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setDirty(true);
  };
  const minutes = useMemo(() => readingMinutes(f.body, f.excerpt), [f.body, f.excerpt]);
  const future = f.publish_at && new Date(f.publish_at).getTime() > Date.now();
  const stateLabel = f.status === "draft" ? "Brouillon" : future ? "Programmé" : "Publié";

  async function save(status?: "draft" | "published") {
    setBusy(true);
    setMsg(null);
    const st = status ?? f.status;
    try {
      await adminJournalSaveFn({
        data: {
          ...f,
          body: f.body,
          cover: f.cover || null,
          id: a0.id,
          og_image: f.og_image || null,
          publish_at: f.publish_at ? new Date(f.publish_at).toISOString() : null,
          status: st,
        },
      });
      setF((x) => ({ ...x, status: st }));
      setDirty(false);
      setMsg({ text: st === "published" ? (future ? "Article programmé." : "Article publié.") : "Brouillon enregistré.", tone: "ok" });
      await router.invalidate();
    } catch (e) {
      setMsg({ text: errorText(e), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  const seoTitle = f.seo_title || f.title;
  const seoDesc = f.seo_description || f.excerpt || f.subtitle;

  return (
    <>
      <PageHead kicker={`Journal · ${stateLabel}`} title={f.title || "Sans titre"}>
        <a className="pro-btn-line" href={`/journal/${a0.slug}?apercu=1`} rel="noreferrer" target="_blank">
          Aperçu
        </a>
      </PageHead>
      <JournalTabs current="articles" />
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}

      <div className="jx-editor">
        <div>
          <section className="pro-panel">
            <div className="pro-form">
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Titre</span>
                <input
                  className="jx-big"
                  onChange={(e) => {
                    up("title", e.target.value);
                    if (!slugTouched) up("slug", slugify(e.target.value));
                  }}
                  value={f.title}
                />
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Sous-titre</span>
                <input onChange={(e) => up("subtitle", e.target.value)} value={f.subtitle} />
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">
                  Introduction éditoriale (chapeau) <Count max={400} v={f.excerpt} />
                </span>
                <textarea onChange={(e) => up("excerpt", e.target.value)} rows={4} value={f.excerpt} />
              </label>
            </div>
          </section>

          <section className="pro-panel">
            <h2 className="pro-h2">Photographie de couverture</h2>
            <ImageField
              label="Couverture"
              onChange={(v) => {
                up("cover", v.src);
                if (v.alt !== undefined && v.alt !== f.cover_alt) up("cover_alt", v.alt ?? "");
              }}
              value={{ alt: f.cover_alt, src: f.cover }}
              withText={false}
            />
            <div className="pro-form" style={{ marginTop: "1rem" }}>
              <label className="pro-field">
                <span className="pro-label">Texte alternatif</span>
                <input onChange={(e) => up("cover_alt", e.target.value)} value={f.cover_alt} />
              </label>
              <label className="pro-field">
                <span className="pro-label">Crédit photo</span>
                <input onChange={(e) => up("cover_credit", e.target.value)} placeholder="Photo : …" value={f.cover_credit} />
              </label>
              <label className="pro-field">
                <span className="pro-label">Mise en page de l'ouverture</span>
                <select onChange={(e) => up("layout", e.target.value as "full")} value={f.layout}>
                  <option value="full">Titre puis photo plein écran (photo horizontale)</option>
                  <option value="split">Titre et photo côte à côte (photo verticale ou carrée)</option>
                </select>
              </label>
            </div>
          </section>

          <section className="pro-panel">
            <h2 className="pro-h2">Article <span className="pro-hint">· {minutes} min de lecture</span></h2>
            <BlocksEditor
              body={f.body}
              known={known}
              onChange={(b) => up("body", b)}
              onKnown={(p) => setKnown((k) => ({ ...k, [p.id]: p }))}
            />
          </section>

          <section className="pro-panel">
            <h2 className="pro-h2">Products featured in this story</h2>
            <p className="pro-hint" style={{ marginBottom: "0.75rem" }}>
              Les produits affichés en fin d'article, avec les boutons de demande de conseil et de rendez-vous.
            </p>
            <ProductPicker
              ids={f.products}
              known={known}
              onChange={(ids, add) => {
                if (add) setKnown((k) => ({ ...k, [add.id]: add }));
                up("products", ids);
              }}
            />
          </section>

          <section className="pro-panel">
            <h2 className="pro-h2">Référencement</h2>
            <div className="pro-form">
              <label className="pro-field pro-field-wide">
                <span className="pro-label">
                  Titre pour Google <Count max={60} v={f.seo_title} />
                </span>
                <input onChange={(e) => up("seo_title", e.target.value)} placeholder={f.title} value={f.seo_title} />
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">
                  Description pour Google <Count max={160} v={f.seo_description} />
                </span>
                <textarea onChange={(e) => up("seo_description", e.target.value)} placeholder={f.excerpt} rows={3} value={f.seo_description} />
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Adresse de l'article</span>
                <input
                  onChange={(e) => {
                    setSlugTouched(true);
                    up("slug", slugify(e.target.value));
                  }}
                  value={f.slug}
                />
                <span className="pro-hint">glamlighting.ma/journal/{f.slug}</span>
              </label>
              <div className="pro-field pro-field-wide">
                <ImageField
                  label="Image de partage (facultatif, sinon la couverture)"
                  onChange={(v) => up("og_image", v.src)}
                  value={{ src: f.og_image }}
                  withText={false}
                />
              </div>
            </div>
            <p className="pro-label" style={{ margin: "1.25rem 0 0.5rem" }}>
              Aperçu dans les résultats de recherche
            </p>
            <div className="jx-serp">
              <div className="jx-serp-url">GLAM lighting › journal › {f.slug}</div>
              <div className="jx-serp-title">{seoTitle.slice(0, 62)}{seoTitle.length > 62 ? "…" : ""} | Journal GLAM lighting</div>
              <div className="jx-serp-desc">{seoDesc.slice(0, 160)}{seoDesc.length > 160 ? "…" : ""}</div>
            </div>
          </section>
        </div>

        <aside className="jx-side">
          <section className="pro-panel">
            <h2 className="pro-h2">Publication</h2>
            <div style={{ display: "grid", gap: "1rem" }}>
              <label className="pro-field">
                <span className="pro-label">Statut</span>
                <select onChange={(e) => up("status", e.target.value as "draft")} value={f.status}>
                  <option value="draft">Brouillon (invisible)</option>
                  <option value="published">Publié ou programmé</option>
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Date de publication</span>
                <input onChange={(e) => up("publish_at", e.target.value)} type="datetime-local" value={f.publish_at} />
                <span className="pro-hint">Une date future programme l'article : il apparaîtra automatiquement à cette date.</span>
              </label>
              <label className="pro-check">
                <input checked={f.featured} onChange={(e) => up("featured", e.target.checked)} type="checkbox" />
                <span>À la une du magazine</span>
              </label>
              <div style={{ display: "grid", gap: "0.5rem" }}>
                <button className="pro-btn" disabled={busy} onClick={() => save("published")} type="button">
                  {future ? "Programmer" : f.status === "published" ? "Mettre à jour" : "Publier"}
                </button>
                <button className="pro-btn-ghost" disabled={busy} onClick={() => save("draft")} type="button">
                  {f.status === "published" ? "Repasser en brouillon" : "Enregistrer le brouillon"}
                </button>
              </div>
            </div>
          </section>
          <section className="pro-panel">
            <h2 className="pro-h2">Classement</h2>
            <div style={{ display: "grid", gap: "1rem" }}>
              <label className="pro-field">
                <span className="pro-label">Rubrique</span>
                <select onChange={(e) => up("category", e.target.value)} value={f.category}>
                  {data.categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Dossier thématique</span>
                <select onChange={(e) => up("dossier_id", e.target.value ? Number(e.target.value) : null)} value={f.dossier_id ?? ""}>
                  <option value="">Aucun</option>
                  {data.dossiers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Auteur</span>
                <select onChange={(e) => up("author_id", e.target.value ? Number(e.target.value) : null)} value={f.author_id ?? ""}>
                  <option value="">Aucun</option>
                  {data.authors.map((au) => (
                    <option key={au.id} value={au.id}>
                      {au.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
          <section className="pro-panel">
            <h2 className="pro-h2">Performances</h2>
            <ul className="pro-list pro-small">
              <li>
                Lectures <strong>{data.stats.view ?? 0}</strong>
              </li>
              <li>
                Clics vers les fiches produits <strong>{data.stats.product ?? 0}</strong>
              </li>
              <li>
                Partages <strong>{data.stats.share ?? 0}</strong>
              </li>
              <li>
                Demandes de conseil et rendez-vous <strong>{data.stats.inquiry ?? 0}</strong>
              </li>
            </ul>
          </section>
          <button
            className="pro-link pro-link-danger"
            onClick={async () => {
              if (!window.confirm("Supprimer définitivement cet article ?")) return;
              try {
                await adminJournalDeleteFn({ data: { id: a0.id } });
                await navigate({ to: "/pro/admin/journal" });
              } catch (e) {
                setMsg({ text: errorText(e), tone: "error" });
              }
            }}
            type="button"
          >
            Supprimer l'article
          </button>
        </aside>
      </div>
      {dirty ? (
        <div className="jx-sticky-save">
          <span className="pro-hint">Modifications non enregistrées</span>
          <button className="pro-btn" disabled={busy} onClick={() => save()} type="button">
            Enregistrer
          </button>
        </div>
      ) : null}
    </>
  );
}
