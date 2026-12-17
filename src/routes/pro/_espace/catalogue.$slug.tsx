import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { AddToProject, useCompare } from "@/components/glam/pro-catalogue";
import { Dialog, fmtSize, formValues, Notice, opt, PageHead, PriceBlock, useAction } from "@/components/glam/pro-ui";
import { DOC_KINDS, proProductFn, quickQuoteFn, serviceRequestFn, toggleFavoriteFn } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/catalogue/$slug")({
  loader: ({ params }) => proProductFn({ data: { slug: params.slug } }),
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.product.name ?? "Produit"} · Catalogue pro | GLAM lighting` }] }),
  component: ProductPro,
});

function ProductPro() {
  const d = Route.useLoaderData();
  const p = d.product;
  const router = useRouter();
  const compare = useCompare();
  const [img, setImg] = useState(0);
  const [fav, setFav] = useState(d.favorite);
  const [dialog, setDialog] = useState<null | "projet" | "prix" | "devis" | "tech">(null);
  const [done, setDone] = useState<string | null>(null);
  const { act, busy, error } = useAction();
  const image = p.images[img] ?? p.images[0];
  const variants = p.variants?.map((v) => v.label);

  async function sendQuote(kind: "devis" | "prix", v: Record<string, string>) {
    const r = await act(
      () => quickQuoteFn({ data: { kind, lines: [{ productId: p.id, qty: Math.max(1, Number(v.qty) || 1), variant: opt(v.variant) }], message: opt(v.message) } }),
      { refresh: false },
    );
    if (r) await router.navigate({ params: { id: String(r.id) }, to: "/pro/devis/$id" });
  }

  return (
    <>
      <nav className="pro-small pro-muted" style={{ marginBottom: "1.25rem" }}>
        <Link to="/pro/catalogue">Catalogue</Link> / <Link search={{ marque: p.brandSlug }} to="/pro/catalogue">{p.brand}</Link> / {p.name}
      </nav>
      {done ? <Notice tone="ok">{done}</Notice> : null}
      <div className="pro-product">
        <div>
          <div className={`pro-product-media glam-bg-${image?.bg ?? "pack"}`}>{image ? <img alt={`${p.name}, ${p.brand}`} src={image.src} /> : null}</div>
          {p.images.length > 1 ? (
            <div className="pro-thumbs">
              {p.images.map((im, i) => (
                <button aria-label={`Photo ${i + 1}`} aria-pressed={i === img} key={im.src} onClick={() => setImg(i)} type="button">
                  <img alt="" src={im.s} />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div>
          <PageHead kicker={`${p.brand} · ${p.type}`} title={p.name} />
          <div className="pro-pricebox">
            <div>
              <span className="pro-label">Votre prix</span>
              <PriceBlock pro={d.pro} />
            </div>
            <div>
              <span className="pro-label">Disponibilité</span>
              <span>{d.pro.availability}</span>
            </div>
            <div>
              <span className="pro-label">Délai estimatif</span>
              <span>{d.pro.leadTime ?? "Confirmé par votre conseiller"}</span>
            </div>
          </div>
          <div className="pro-head-actions" style={{ marginBottom: "1.75rem" }}>
            <button className="pro-btn" onClick={() => setDialog("projet")} type="button">
              Ajouter à un projet
            </button>
            <button className="pro-btn-ghost" onClick={() => setDialog(d.pro.amount == null ? "prix" : "devis")} type="button">
              {d.pro.amount == null ? "Demander un prix" : "Demander un devis"}
            </button>
            <button
              aria-pressed={fav}
              className="pro-btn-line"
              onClick={async () => {
                const r = await act(() => toggleFavoriteFn({ data: { productId: p.id } }), { refresh: false });
                if (r) setFav(r.favorite);
              }}
              type="button"
            >
              {fav ? "♥ Dans vos favoris" : "♡ Favori"}
            </button>
            <button className="pro-btn-line" onClick={() => compare.toggle(p.id)} type="button">
              {compare.ids.includes(p.id) ? "✓ À comparer" : "Comparer"}
            </button>
          </div>
          {compare.ids.length > 1 ? (
            <p className="pro-small">
              <a className="pro-link" href={`/pro/comparer?ids=${compare.ids.join(",")}`}>
                Comparer {compare.ids.length} références
              </a>
            </p>
          ) : null}
          {p.desc.map((t) => (
            <p key={t.slice(0, 30)} style={{ lineHeight: 1.7 }}>
              {t}
            </p>
          ))}
          <h2 className="pro-h3" style={{ marginTop: "2rem" }}>
            Caractéristiques
          </h2>
          <dl className="pro-specs">
            <div>
              <dt>Référence</dt>
              <dd>{p.ref || "—"}</dd>
            </div>
            {variants?.length ? (
              <div>
                <dt>{p.variantKind === "Taille" ? "Tailles" : p.variantKind === "Diffuseur" ? "Diffuseurs" : "Finitions"}</dt>
                <dd>{variants.join(" · ")}</dd>
              </div>
            ) : null}
            {d.specs.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>

          <h2 className="pro-h3" style={{ marginTop: "2rem" }}>
            Documents techniques
          </h2>
          <ul className="pro-list">
            <li>
              <span className="pro-list-main">
                <a href={`/fiche/${p.slug}`} rel="noreferrer" target="_blank">
                  Fiche technique GLAM, imprimable
                </a>
                <span className="pro-list-meta">Dimensions, éclairage, matériaux, finitions</span>
              </span>
            </li>
            {p.fiche.pdf ? (
              <li>
                <span className="pro-list-main">
                  <a href={p.fiche.pdf} rel="noreferrer" target="_blank">
                    {p.fiche.pdfLabel ?? "Fiche éditeur (PDF)"}
                  </a>
                  <span className="pro-list-meta">{p.fiche.source}</span>
                </span>
              </li>
            ) : null}
            {d.docs.map((doc) => (
              <li key={doc.id}>
                <span className="pro-list-main">
                  <a href={doc.url ?? `/pro/api/fichier/doc-${doc.id}`} rel="noreferrer" target="_blank">
                    {doc.title}
                  </a>
                  <span className="pro-list-meta">
                    {DOC_KINDS[doc.kind] ?? doc.kind}
                    {doc.size ? ` · ${fmtSize(doc.size)}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="pro-small pro-muted">
            Besoin d'un plan DWG, d'un modèle BIM ou d'un fichier IES ?{" "}
            <button className="pro-link" onClick={() => setDialog("tech")} type="button">
              Demander à votre conseiller
            </button>
          </p>
        </div>
      </div>

      <Dialog onClose={() => setDialog(null)} open={dialog === "projet"} title="Ajouter à un projet">
        <AddToProject
          onDone={(id) => {
            setDialog(null);
            setDone("Ajouté au projet.");
            void router.navigate({ params: { id: String(id) }, to: "/pro/projets/$id" });
          }}
          productId={p.id}
          productName={`${p.brand} ${p.name}`}
          projects={d.projects}
          variants={variants}
        />
      </Dialog>

      <Dialog onClose={() => setDialog(null)} open={dialog === "prix" || dialog === "devis"} title={dialog === "prix" ? "Demande de prix personnalisé" : "Demande de devis"}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <form
          className="pro-form"
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuote(dialog === "prix" ? "prix" : "devis", formValues(e.currentTarget));
          }}
        >
          <label className="pro-field">
            <span className="pro-label">Quantité</span>
            <input defaultValue={1} min={1} name="qty" type="number" />
          </label>
          {variants?.length ? (
            <label className="pro-field">
              <span className="pro-label">Finition ou taille</span>
              <select name="variant">
                {variants.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Message</span>
            <textarea name="message" placeholder="Projet, délai souhaité, conditions particulières…" />
          </label>
          <div className="pro-form-actions">
            <button className="pro-btn" disabled={busy} type="submit">
              Envoyer
            </button>
          </div>
        </form>
      </Dialog>

      <Dialog onClose={() => setDialog(null)} open={dialog === "tech"} title="Recommandation technique">
        {error ? <Notice tone="error">{error}</Notice> : null}
        <form
          className="pro-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            const r = await act(() => serviceRequestFn({ data: { kind: "technique", message: `${p.brand} ${p.name} (réf. ${p.ref}) : ${v.message ?? ""}`, productId: p.id } }), { refresh: false });
            if (r) {
              setDialog(null);
              setDone("Demande envoyée à votre conseiller.");
            }
          }}
          style={{ gridTemplateColumns: "1fr" }}
        >
          <label className="pro-field">
            <span className="pro-label">Votre besoin</span>
            <textarea name="message" placeholder="Plan DWG, modèle Revit, photométrie IES, compatibilité variateur, hauteur sous plafond…" required />
          </label>
          <div className="pro-form-actions">
            <button className="pro-btn" disabled={busy} type="submit">
              Envoyer
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
