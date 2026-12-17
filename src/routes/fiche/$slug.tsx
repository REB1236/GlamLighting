import { createFileRoute, notFound } from "@tanstack/react-router";
import { useState } from "react";

import "@/glam.css";
import { priceLabel, specRows } from "@/glam-catalog";
import { getProduct } from "@/lib/catalog.functions";
import { abs, clip } from "@/lib/seo";

export const Route = createFileRoute("/fiche/$slug")({
  loader: async ({ params }) => {
    const data = await getProduct({ data: { slug: params.slug } });
    if (!data) throw notFound();
    return { product: data.product };
  },
  head: ({ loaderData }) =>
    loaderData
      ? {
          // Printable duplicate of the product page: kept out of Google, which indexes the product page.
          links: [{ href: abs(`/produit/${loaderData.product.slug}`), rel: "canonical" }],
          meta: [
            { title: `Fiche technique · ${loaderData.product.name} · ${loaderData.product.brand} | GLAM lighting` },
            { content: clip(loaderData.product.desc.join(" ") || `Fiche technique ${loaderData.product.name}`), name: "description" },
            { content: "noindex, follow", name: "robots" },
          ],
        }
      : {},
  component: FichePage,
});

function FichePage() {
  const { product: p } = Route.useLoaderData();
  const variants = p.variants ?? [];
  const [pick, setPick] = useState(0);
  const chosen = variants[pick];
  const img =
    p.images[
      typeof chosen?.image === "number"
        ? Math.min(chosen.image, p.images.length - 1)
        : 0
    ];
  const rows = specRows(p, chosen);

  return (
    <div className="glam glam-fiche-page">
      <div className="glam-fiche-toolbar">
        <a href={`/produit/${p.slug}`}>
          <span aria-hidden="true">←</span> Retour à la fiche produit
        </a>
        <div>
          {p.fiche.pdf ? (
            <a
              className="glam-fiche-btn-ghost"
              href={p.fiche.pdf}
              rel="noreferrer"
              target="_blank"
            >
              {p.fiche.pdfLabel ?? "Fiche éditeur (PDF)"}
            </a>
          ) : null}
          <button
            className="glam-fiche-btn"
            onClick={() => window.print()}
            type="button"
          >
            Imprimer ou enregistrer en PDF
          </button>
        </div>
      </div>

      <article className="glam-fiche">
        <header className="glam-fiche-head">
          <img
            alt="GLAM lighting"
            height="44"
            src="/assets/glam/logo-on-nuit.png"
            width="146"
          />
          <div>
            <span>Fiche technique</span>
            <span>{p.brand}</span>
          </div>
        </header>

        <div className="glam-fiche-body">
          <figure>
            <img alt={`${p.type} ${p.name}, ${p.brand}`} src={img.src} />
            {p.credit ? <figcaption>{p.credit}</figcaption> : null}
          </figure>
          <div>
            <p className="glam-fiche-kicker">
              {p.brand} · {p.type}
              {p.collection ? ` · ${p.collection}` : ""}
            </p>
            <h1>{p.name}</h1>
            {p.desc.map((t) => (
              <p className="glam-fiche-desc" key={t.slice(0, 40)}>
                {t}
              </p>
            ))}
          </div>
        </div>

        {variants.length ? (
          <div className="glam-fiche-variants">
            <span>
              {p.variantKind === "Taille"
                ? "Taille"
                : p.variantKind === "Diffuseur"
                  ? "Diffuseur"
                  : "Finition"}
            </span>
            <div>
              {variants.map((v, i) => (
                <button
                  aria-pressed={i === pick}
                  key={v.ref + v.label}
                  onClick={() => setPick(i)}
                  type="button"
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <table className="glam-fiche-table">
          <caption>Caractéristiques</caption>
          <tbody>
            <tr>
              <th scope="row">Référence</th>
              <td>{chosen ? chosen.ref : p.ref}</td>
            </tr>
            <tr>
              <th scope="row">Type</th>
              <td>{p.type}</td>
            </tr>
            {rows.map(([k, v]) => (
              <tr key={k}>
                <th scope="row">{k}</th>
                <td>{v}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">Prix</th>
              <td>{priceLabel(p)}</td>
            </tr>
          </tbody>
        </table>

        <footer className="glam-fiche-foot">
          {p.fiche.note ? <p>{p.fiche.note}</p> : null}
          <p>
            Source : {p.fiche.source ?? p.brand}. Données éditeur, à
            confirmer à la commande.
          </p>
          <p>
            GLAM lighting · 20, rue du 16 Novembre, Agdal, Rabat · 05 37 67 02
            62 · contact@glamlighting.ma · glamlighting.ma
          </p>
        </footer>
      </article>
    </div>
  );
}
