import { createFileRoute, notFound } from "@tanstack/react-router";
import { useState } from "react";

import {
  GlamFooter,
  GlamHeader,
  ProductCard,
} from "@/components/glam/chrome";
import { InquiryForm } from "@/components/glam/inquiry-form";
import { useSiteChrome } from "@/components/glam/site-chrome";
import { priceLabel, specRows } from "@/glam-catalog";
import { telHref, whatsappHref } from "@/lib/site/content";
import { getProduct } from "@/lib/catalog.functions";
import { abs, breadcrumbLd, clip, ORG_ID, seo } from "@/lib/seo";

function priceNumberOf(price: string | null) {
  if (!price) return null;
  const n = Number(price.replace(/[^0-9,]/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const Route = createFileRoute("/produit/$slug")({
  loader: async ({ params }) => {
    const data = await getProduct({ data: { slug: params.slug } });
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const p = loaderData.product;
    const path = `/produit/${p.slug}`;
    const images = p.images.slice(0, 6).map((i) => abs(i.src));
    const amount = priceNumberOf(p.price);
    return seo({
      description: loaderData.seo.description,
      image: p.images[p.cardImg ?? 0]?.src ?? p.images[0]?.src,
      imageAlt: `${p.name}, ${p.brand}`,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Product",
          brand: { "@type": "Brand", name: p.brand, url: abs(`/marques/${p.brandSlug}`) },
          category: p.type,
          description: clip(p.desc.join(" ") || loaderData.seo.description, 1000),
          image: images,
          ...(p.ref?.trim() ? { mpn: p.ref.trim(), sku: p.ref.trim() } : {}),
          name: p.name,
          url: abs(path),
          // Price only where the site shows one (Eglo); availability is never stated.
          ...(amount
            ? { offers: { "@type": "Offer", price: amount.toFixed(2), priceCurrency: "MAD", seller: { "@id": ORG_ID }, url: abs(path) } }
            : {}),
        },
        breadcrumbLd([
          ["Accueil", "/"],
          ["Marques", "/marques"],
          [p.brand, `/marques/${p.brandSlug}`],
          [p.name, path],
        ]),
      ],
      path: `/produit/${loaderData.seo.canonical}`,
      title: loaderData.seo.title,
      type: "product",
    });
  },
  component: ProductPage,
});

function DocIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="18"
      stroke="currentColor"
      strokeWidth="1.4"
      viewBox="0 0 24 24"
      width="18"
    >
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M10 13h6M10 17h6" />
    </svg>
  );
}

function ProductPage() {
  const { product: p, related, relatedTitle } = Route.useLoaderData();
  const [active, setActive] = useState(0);
  const variants = p.variants ?? [];
  const [pick, setPick] = useState(0);
  const chosen = variants[pick];
  const image = p.images[Math.min(active, p.images.length - 1)];
  const ref = chosen ? chosen.ref : p.ref;
  const kind = (p.variantKind ?? "Finition").toLowerCase();
  const [asking, setAsking] = useState(false);
  const site = useSiteChrome();
  const wa = site.contact.whatsapp
    ? whatsappHref(site.contact.whatsapp, `Bonjour, je suis intéressé(e) par ${p.brand} ${p.name}${chosen ? `, ${kind} ${chosen.label}` : ""}${ref ? ` (réf. ${ref})` : ""}.`)
    : null;
  const rows = specRows(p, chosen);

  function choose(i: number) {
    setPick(i);
    const img = variants[i]?.image;
    if (typeof img === "number") setActive(img);
  }

  return (
    <div className="glam">
      <GlamHeader solid />
      <main className="glam-product" id="contenu">
        <nav aria-label="Fil d'Ariane" className="glam-crumbs glam-crumbs-ink">
          <a href="/">Accueil</a> /{" "}
          <a href={`/marques/${p.brandSlug}`}>{p.brand}</a> / {p.name}
        </nav>

        <div className="glam-product-top">
          <div className="glam-gallery">
            <div className={`glam-gallery-main glam-bg-${image.bg}`}>
              <img
                alt={`${p.type} ${p.name}, ${p.brand}`}
                decoding="async"
                fetchPriority="high"
                height={image.h}
                src={image.src}
                width={image.w}
              />
            </div>
            {p.credit ? (
              <p className="glam-credit glam-credit-ink">{p.credit}</p>
            ) : null}
            {p.images.length > 1 ? (
              <div className="glam-gallery-thumbs">
                {p.images.map((img, i) => (
                  <button
                    aria-label={`Afficher la photo ${i + 1}`}
                    aria-pressed={i === active}
                    key={img.src}
                    onClick={() => setActive(i)}
                    type="button"
                  >
                    <span className={`glam-bg-${img.bg}`}>
                      <img alt="" height={600} src={img.s} width={480} />
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="glam-product-info">
            <a className="glam-eyebrow" href={`/marques/${p.brandSlug}`}>
              {p.brand}
            </a>
            <h1 className="glam-h1 glam-h1-ink">{p.name}</h1>
            <div className="glam-product-text">
              {p.desc.map((t) => (
                <p key={t.slice(0, 40)}>{t}</p>
              ))}
            </div>

            {variants.length ? (
              <fieldset className="glam-finishes">
                <legend>
                  {p.variantKind === "Taille"
                    ? "Tailles disponibles"
                    : p.variantKind === "Diffuseur"
                      ? "Diffuseurs disponibles"
                      : "Finitions disponibles"}
                </legend>
                <div>
                  {variants.map((v, i) => (
                    <button
                      aria-pressed={i === pick}
                      key={v.ref + v.label}
                      onClick={() => choose(i)}
                      type="button"
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            ) : null}

            <dl className="glam-specs">
              <div>
                <dt>Type</dt>
                <dd>{p.type}</dd>
              </div>
              {ref ? (
                <div>
                  <dt>Référence</dt>
                  <dd>{ref}</dd>
                </div>
              ) : null}
              {rows.slice(0, 2).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              <div>
                <dt>Prix</dt>
                <dd>{priceLabel(p)}</dd>
              </div>
            </dl>

            <div className="glam-doc-actions">
              <a className="glam-cta-fiche" href={`/fiche/${p.slug}`}>
                <DocIcon />
                <span>
                  Fiche technique
                  <small>Dimensions, éclairage, matériaux, finitions</small>
                </span>
              </a>
              {p.fiche.pdf ? (
                <a
                  className="glam-cta-pdf"
                  href={p.fiche.pdf}
                  rel="noreferrer"
                  target="_blank"
                >
                  {p.fiche.pdfLabel ?? "Fiche éditeur (PDF)"}{" "}
                  <span aria-hidden="true">↗</span>
                </a>
              ) : p.fiche.page ? (
                <a
                  className="glam-cta-pdf"
                  href={p.fiche.page}
                  rel="noreferrer"
                  target="_blank"
                >
                  {p.fiche.pageLabel ?? "Page éditeur"}{" "}
                  <span aria-hidden="true">↗</span>
                </a>
              ) : null}
            </div>

            <button aria-controls="demande" aria-expanded={asking} className="glam-cta-ask" onClick={() => setAsking((v) => !v)} type="button">
              Demander cette pièce
            </button>
            {asking ? (
              <div className="glam-ask-panel" id="demande">
                <InquiryForm
                  kind="renseignement"
                  onDone={() => setAsking(false)}
                  product={{ id: p.id, label: `${p.brand} ${p.name}${ref ? ` (réf. ${ref})` : ""}` }}
                  variant={chosen ? `${p.variantKind ?? "Finition"} ${chosen.label}` : undefined}
                />
              </div>
            ) : null}
            <a className="glam-cta-tel glam-product-tel" href={telHref(site.contact.phone)}>
              Appeler le showroom · {site.contact.phone}
            </a>
            {wa ? (
              <a className="glam-cta-tel glam-product-tel" href={wa} rel="noreferrer" target="_blank">
                Écrire sur WhatsApp
              </a>
            ) : null}

            <ul className="glam-product-notes">
              <li>Installation par l'équipe GLAM</li>
              <li>Garantie 2 ans sur les luminaires</li>
              <li>Données éditeur, à confirmer à la commande</li>
            </ul>
          </div>
        </div>

        {related.length ? (
          <section className="glam-related">
            <h2 className="glam-h2">{relatedTitle}</h2>
            <div className="glam-grid">
              {related.map((r) => (
                <ProductCard key={r.id} p={r} />
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <GlamFooter />
    </div>
  );
}
