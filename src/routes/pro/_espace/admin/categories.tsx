import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { PageHead } from "@/components/glam/pro-ui";
import { categoriesFn } from "@/lib/admin/catalogue.functions";

export const Route = createFileRoute("/pro/_espace/admin/categories")({
  loader: () => categoriesFn(),
  head: () => ({ meta: [{ title: "Collections et catégories · Administration | GLAM lighting" }] }),
  component: Categories,
});

function Categories() {
  const d = Route.useLoaderData();
  const [brand, setBrand] = useState("");
  const collections = d.collections.filter((c) => !brand || c.brandSlug === brand);
  return (
    <>
      <PageHead
        kicker="Catalogue produits"
        lead="Les catégories et collections viennent des fiches produits : pour en créer une ou déplacer un produit, modifiez le type ou la collection dans sa fiche."
        title="Collections et catégories"
      />
      <div className="ax-kpis">
        {d.brands.map((b) => (
          <a className="ax-kpi" href={`/pro/admin/produits?brand=${b.slug}`} key={b.slug}>
            <span className="ax-kpi-label">{b.name}</span>
            <span className="ax-kpi-value">{b.n}</span>
            <span className="ax-kpi-note">produit(s) en ligne</span>
          </a>
        ))}
      </div>
      <div className="pro-grid-2">
        <section className="pro-panel">
          <h2 className="pro-h2">Catégories ({d.types.length})</h2>
          <ul className="pro-list">
            {d.types.map((t) => (
              <li key={t.name}>
                <span className="pro-list-main">
                  <a href={`/pro/admin/produits?q=${encodeURIComponent(t.name)}`}>{t.name}</a>
                  <span className="pro-list-meta">{t.brands.map((b) => `${b.b} ${b.n}`).join(" · ")}</span>
                </span>
                <span className="pro-list-meta">{t.n}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="pro-panel">
          <div className="pro-panel-head">
            <h2 className="pro-h2">Collections ({collections.length})</h2>
            <select aria-label="Marque" onChange={(e) => setBrand(e.target.value)} value={brand}>
              <option value="">Toutes les marques</option>
              {d.brands.map((b) => (
                <option key={b.slug} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <ul className="pro-list ax-collections">
            {collections.map((c) => (
              <li key={c.brandSlug + c.name}>
                {c.img ? <img alt="" loading="lazy" src={c.img} /> : null}
                <span className="pro-list-main">
                  <a href={`/pro/admin/produits?brand=${c.brandSlug}&q=${encodeURIComponent(c.name)}`}>{c.name}</a>
                  <span className="pro-list-meta">{c.brand}</span>
                </span>
                <span className="pro-list-meta">{c.n}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
