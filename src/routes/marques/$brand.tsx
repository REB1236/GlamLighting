import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";

import {
  GlamFooter,
  GlamHeader,
  ProductCard,
} from "@/components/glam/chrome";
import { getBrand } from "@/lib/catalog.functions";
import { abs, breadcrumbLd, clip, seo, webPageLd } from "@/lib/seo";
import { searchText } from "@/lib/search-param";

const price = z.coerce.number().min(0).max(1e8).optional().catch(undefined);

const searchSchema = z.object({
  max: price,
  min: price,
  page: z.coerce.number().int().min(1).optional().catch(undefined),
  q: searchText().optional().catch(undefined),
  sort: z.string().max(20).optional().catch(undefined),
  style: z.string().max(60).optional().catch(undefined),
  type: z.string().max(60).optional().catch(undefined),
  u: z.string().max(40).optional().catch(undefined),
});

export const Route = createFileRoute("/marques/$brand")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({
    max: search.max,
    min: search.min,
    page: search.page,
    q: search.q,
    sort: search.sort,
    style: search.style,
    type: search.type,
    u: search.u,
  }),
  loader: async ({ params, deps }) => {
    const data = await getBrand({ data: { brand: params.brand, ...deps } });
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return {};
    const b = loaderData.brand;
    // Sorted, filtered or paginated variants: Google follows their links but does not index them.
    const sp = match.search;
    // Pages 2, 3… are indexed with their own address so Google reaches every product; filtered or sorted lists are not.
    const variant = Boolean(sp.sort || sp.style || sp.type || sp.q || sp.min || sp.max);
    const u = loaderData.list?.u;
    const uName = loaderData.list?.uName;
    const pg = !variant && loaderData.list && loaderData.list.page > 1 ? loaderData.list.page : 1;
    const qs = new URLSearchParams();
    if (u) qs.set("u", u);
    if (pg > 1) qs.set("page", String(pg));
    const path = `/marques/${b.slug}${qs.size ? `?${qs}` : ""}`;
    const pageSuffix = pg > 1 ? ` (page ${pg})` : "";
    const baseTitle = loaderData.seo?.title && !u ? loaderData.seo.title : uName ? `${uName} ${b.name} à Rabat | GLAM lighting` : `${b.name} à Rabat | GLAM lighting`;
    const title = pg === 1 ? baseTitle : baseTitle.endsWith(" | GLAM lighting") ? `${baseTitle.slice(0, -16)}${pageSuffix} | GLAM lighting` : `${baseTitle}${pageSuffix}`;
    const baseDescription = loaderData.seo?.description && !u ? loaderData.seo.description : `${uName ? `${uName} ${b.name}. ` : ""}${b.intro}`;
    const description = pg > 1 ? `Page ${pg} sur ${loaderData.list?.pages}. ${baseDescription}` : baseDescription;
    return seo({
      description,
      image: b.hero ?? b.card ?? null,
      imageAlt: b.heroAlt || b.name,
      jsonLd: [
        { "@context": "https://schema.org", "@type": "Brand", description: clip(b.intro), name: b.name, url: abs(`/marques/${b.slug}`) },
        breadcrumbLd([
          ["Accueil", "/"],
          ["Marques", "/marques"],
          [b.name, `/marques/${b.slug}`],
          ...(uName ? [[uName, path] as [string, string]] : []),
        ]),
        webPageLd({ description, name: title, path, type: "CollectionPage" }),
      ],
      noindex: variant,
      path,
      title,
    });
  },
  component: BrandPage,
});

function gid(name: string) {
  return `g-${name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, "-")}`;
}

interface ListState {
  min?: number | null;
  max?: number | null;
  u?: string;
  type?: string;
  style?: string;
  q?: string;
  sort?: string;
  page?: number;
}

function href(brand: string, o: ListState) {
  const sp = new URLSearchParams();
  if (o.u) sp.set("u", o.u);
  if (o.type) sp.set("type", o.type);
  if (o.style) sp.set("style", o.style);
  if (o.sort) sp.set("sort", o.sort);
  if (o.q) sp.set("q", o.q);
  if (o.min) sp.set("min", String(o.min));
  if (o.max) sp.set("max", String(o.max));
  if (o.page && o.page > 1) sp.set("page", String(o.page));
  const qs = sp.toString();
  return `/marques/${brand}${qs ? `?${qs}` : ""}#catalogue`;
}

function BrandPage() {
  const { brand, groups, list, tiles, total } = Route.useLoaderData();
  const state: ListState = list
    ? { max: list.max, min: list.min, q: list.q, sort: list.sort, style: list.style, type: list.type, u: list.u }
    : {};

  return (
    <div className="glam">
      <GlamHeader solid />
      <main id="contenu">
        <section
          className={
            brand.hero ? "glam-bhero glam-bhero-image" : "glam-bhero"
          }
        >
          {brand.hero ? (
            <img
              alt={brand.heroAlt}
              className="glam-bhero-bg"
              decoding="async"
              fetchPriority="high"
              sizes="100vw"
              src={heroVariant(brand.hero, 1600)}
              srcSet={`${heroVariant(brand.hero, 800)} 800w, ${heroVariant(brand.hero, 1600)} 1600w`}
            />
          ) : null}
          <div className="glam-bhero-copy">
            <nav aria-label="Fil d'Ariane" className="glam-crumbs">
              <a href="/">Accueil</a> / <a href="/#marques">Marques</a> /{" "}
              {brand.name}
            </nav>
            <h1 className="glam-h1">{brand.name}</h1>
            <p className="glam-bhero-origin">
              {brand.origin} · {brand.pricing} · {total} pièces
            </p>
            {brand.credit ? (
              <p className="glam-credit">{brand.credit}</p>
            ) : null}
          </div>
        </section>

        <section className="glam-bintro">
          <p>{brand.intro}</p>
          <a className="glam-cta-visit" href={`/contact?marque=${brand.slug}#rendez-vous`}>
            Voir ces pièces au showroom
          </a>
        </section>

        {groups ? (
          <>
            {groups.length > 1 ? (
              <nav aria-label="Collections" className="glam-chips">
                {groups.map((g) => (
                  <a href={`#${gid(g.name)}`} key={g.name}>
                    {g.name} <span>{g.items.length}</span>
                  </a>
                ))}
              </nav>
            ) : null}
            {groups.map((g) => (
              <section className="glam-group" id={gid(g.name)} key={g.name}>
                <h2 className="glam-h2">{g.name}</h2>
                <div className="glam-grid">
                  {g.items.map((p) => (
                    <ProductCard key={p.id} p={p} />
                  ))}
                </div>
              </section>
            ))}
          </>
        ) : null}

        {tiles && list ? (
          <nav aria-label="Familles de luminaires" className="glam-univers" id="familles">
            {tiles.map((t) => (
              <a
                aria-current={t.slug === list.u ? "page" : undefined}
                className="glam-univers-tile"
                href={href(brand.slug, { sort: list.sort, u: t.slug === list.u ? undefined : t.slug })}
                key={t.slug}
              >
                <span className="glam-univers-media">
                  {t.img ? (
                    <img alt="" decoding="async" height={600} loading="lazy" src={t.img.s} width={480} />
                  ) : null}
                </span>
                <span className="glam-univers-name">{t.name}</span>
                <span className="glam-univers-count">{t.count} pièces</span>
              </a>
            ))}
          </nav>
        ) : null}

        {list ? (
          <section className="glam-group glam-catalogue" id="catalogue">
            <div className="glam-catalogue-head">
              <h2 className="glam-h2">{list.uName || "Tout le catalogue"}</h2>
              {list.u ? (
                <a href={href(brand.slug, { sort: list.sort })}>Voir toutes les familles</a>
              ) : null}
            </div>

            <form
              action={`/marques/${brand.slug}#catalogue`}
              className="glam-search"
              method="get"
              onSubmit={(e) => {
                // Empty fields stay out of the address.
                for (const el of Array.from(e.currentTarget.elements)) if (el instanceof HTMLInputElement && el.name && !el.value.trim()) el.disabled = true;
              }}
            >
              {list.sort ? <input name="sort" type="hidden" value={list.sort} /> : null}
              <label htmlFor="glam-q">Rechercher</label>
              <input
                autoComplete="off"
                defaultValue={list.q}
                enterKeyHint="search"
                id="glam-q"
                name="q"
                placeholder="Nom ou référence, ex. 94497"
                type="search"
              />
              {list.priceRange ? (
                <span className="glam-price-range">
                  <span>Prix</span>
                  <input aria-label="Prix minimum en MAD" defaultValue={list.min ?? ""} inputMode="numeric" min={0} name="min" placeholder="min" type="number" />
                  <span aria-hidden="true">–</span>
                  <input aria-label="Prix maximum en MAD" defaultValue={list.max ?? ""} inputMode="numeric" min={0} name="max" placeholder="max" type="number" />
                  <span>MAD</span>
                </span>
              ) : null}
              <button type="submit">Chercher</button>
              {list.q || list.min || list.max ? (
                <a className="glam-search-reset" href={href(brand.slug, { sort: list.sort })}>
                  Effacer
                </a>
              ) : null}
            </form>

            {list.u && list.types.length > 1 ? (
              <div className="glam-filter">
                <span className="glam-filter-label" id="f-type">Type</span>
                <nav aria-labelledby="f-type" className="glam-chips glam-chips-flat">
                  <a
                    aria-current={list.type ? undefined : "page"}
                    href={href(brand.slug, { ...state, page: undefined, style: undefined, type: undefined })}
                  >
                    Tous
                  </a>
                  {list.types.map((f) => (
                    <a
                      aria-current={f.name === list.type ? "page" : undefined}
                      href={href(brand.slug, { ...state, page: undefined, style: undefined, type: f.name })}
                      key={f.name}
                    >
                      {f.name} <span>{f.count}</span>
                    </a>
                  ))}
                </nav>
              </div>
            ) : null}

            {list.styles.length ? (
              <div className="glam-filter">
                <span className="glam-filter-label" id="f-style">Style</span>
                <nav aria-labelledby="f-style" className="glam-chips glam-chips-flat">
                  <a
                    aria-current={list.style ? undefined : "page"}
                    href={href(brand.slug, { ...state, page: undefined, style: undefined })}
                  >
                    Tous
                  </a>
                  {list.styles.map((f) => (
                    <a
                      aria-current={f.name === list.style ? "page" : undefined}
                      href={href(brand.slug, { ...state, page: undefined, style: f.name })}
                      key={f.name}
                    >
                      {f.name} <span>{f.count}</span>
                    </a>
                  ))}
                </nav>
              </div>
            ) : null}

            <div className="glam-count-row">
              <p className="glam-count" role="status">
                {list.count} {list.count > 1 ? "pièces" : "pièce"}
                {list.q ? ` · « ${list.q} »` : ""}
                {list.min || list.max ? ` · ${list.min ? `dès ${list.min} MAD` : ""}${list.min && list.max ? " " : ""}${list.max ? `jusqu'à ${list.max} MAD` : ""}` : ""}
              </p>
              <nav aria-label="Trier" className="glam-sort">
                <span>Trier :</span>
                {[
                  ["", "Par type"],
                  ["prix", "Prix croissant"],
                  ["prix-desc", "Prix décroissant"],
                ].map(([k, label]) => (
                  <a
                    aria-current={list.sort === k ? "page" : undefined}
                    href={href(brand.slug, { ...state, page: undefined, sort: k || undefined })}
                    key={k}
                  >
                    {label}
                  </a>
                ))}
              </nav>
            </div>

            {list.items.length ? (
              <div className="glam-grid">
                {list.items.map((p) => (
                  <ProductCard key={p.id} p={p} />
                ))}
              </div>
            ) : (
              <p className="glam-empty">
                Aucune pièce ne correspond. Essayez un autre mot ou retirez un filtre.
              </p>
            )}
            {list.pages > 1 ? (
              <nav aria-label="Pages" className="glam-pages">
                {list.page > 1 ? (
                  <a href={href(brand.slug, { ...state, page: list.page - 1 })} rel="prev">
                    <span aria-hidden="true">←</span> Précédent
                  </a>
                ) : (
                  <span />
                )}
                <span>
                  Page {list.page} sur {list.pages}
                </span>
                {list.page < list.pages ? (
                  <a href={href(brand.slug, { ...state, page: list.page + 1 })} rel="next">
                    Suivant <span aria-hidden="true">→</span>
                  </a>
                ) : (
                  <span />
                )}
              </nav>
            ) : null}
          </section>
        ) : null}
      </main>
      <GlamFooter />
    </div>
  );
}

/** Light WebP copies of the brand photo (800 and 1600 px wide), cut next to the original. */
function heroVariant(src: string, width: 800 | 1600) {
  return src.replace(/\.(jpe?g|png|webp)$/i, `-${width}.webp`);
}
