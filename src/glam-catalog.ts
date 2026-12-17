// Types, brands and pure helpers. The product data itself is server-only
// (src/lib/catalog.server.ts), so the full catalogue never ships to the browser.

export interface GlamImage {
  src: string;
  /** 480 × 600 version for grids and thumbnails. */
  s: string;
  w: number;
  h: number;
  /** pack: white packshot, dark: plain dark backdrop, cover: photo in situ. */
  bg: "pack" | "dark" | "cover";
}

export interface GlamProduct {
  id: number;
  slug: string;
  name: string;
  brand: string;
  brandSlug: string;
  ref: string;
  type: string;
  collection: string | null;
  /** Eglo product line, used to link the other finishes and sizes. */
  family?: string;
  /** Eglo finish in a few words, shown on cards. */
  finish?: string;
  /** Eglo product line (Vintage, Cristal et design…), used as a filter. */
  style?: string;
  /** Units in stock in the GLAM shop when the catalogue was imported. */
  stock?: number;
  price: string | null;
  desc: string[];
  images: GlamImage[];
  /** Index of the image used on cards (a white packshot when there is one). */
  cardImg?: number;
  variants?: GlamVariant[];
  variantKind?: string;
  credit?: string;
  outdoor?: boolean;
  specs: [string, string][];
  fiche: GlamFiche;
}

export interface GlamVariant {
  label: string;
  ref: string;
  image?: number;
  specs?: { dims: string; light: string; mat: string; fins: string };
}

export interface GlamFiche {
  pdf?: string;
  pdfLabel?: string;
  page?: string;
  pageLabel?: string;
  source?: string;
  note?: string;
}

/** What a product card needs. */
export interface GlamCard {
  id: number;
  slug: string;
  name: string;
  brand: string;
  detail: string;
  price: string;
  img: GlamImage;
}

export function specRows(p: GlamProduct, v?: GlamVariant): [string, string][] {
  if (!v?.specs) return p.specs;
  const o = v.specs;
  return p.specs.map(([k, val]) => {
    if (k === "Dimensions") return [k, o.dims];
    if (k === "Source lumineuse") return [k, o.light];
    return [k, val];
  });
}

export interface GlamBrand {
  slug: string;
  name: string;
  origin: string;
  pricing: string;
  intro: string;
  hero: string | null;
  heroAlt: string;
  credit: string | null;
  card: string;
  groupBy: "collection" | "type";
}

/** A family of types, used to organise a large brand page. */
export interface GlamUnivers {
  slug: string;
  name: string;
  types: string[];
  /** Product whose packshot illustrates the family. */
  cover: number;
}

export const EGLO_UNIVERS: GlamUnivers[] = [
  {
    cover: 2048,
    name: "Suspensions et lustres",
    slug: "suspensions",
    types: ["Suspension", "Suspension linéaire", "Lustre"],
  },
  {
    cover: 64,
    name: "Plafonniers",
    slug: "plafonniers",
    types: ["Plafonnier", "Applique et plafonnier"],
  },
  { cover: 1215, name: "Appliques", slug: "appliques", types: ["Applique"] },
  {
    cover: 1217,
    name: "Lampes et lampadaires",
    slug: "lampes",
    types: ["Lampe de table", "Lampadaire", "Lampe de bureau", "Lampe à pince"],
  },
  {
    cover: 77,
    name: "Spots et encastrés",
    slug: "spots",
    types: ["Spot", "Spot encastrable", "Spot sur rail", "Accessoire pour rail"],
  },
  {
    cover: 1990,
    name: "Extérieur",
    slug: "exterieur",
    types: [
      "Applique extérieure",
      "Borne",
      "Lampadaire extérieur",
      "Projecteur",
      "Spot encastrable extérieur",
      "Suspension extérieure",
      "Piquet de terre",
      "Lampe extérieure",
    ],
  },
  { cover: 390, name: "Ampoules", slug: "ampoules", types: ["Ampoule"] },
  { cover: 2639, name: "Living (décoration)", slug: "living", types: ["Assiette décorative", "Bol décoratif", "Bougeoir", "Bougie", "Bougie LED", "Buffet", "Cache-pot", "Cadre photo", "Corbeille", "Coupe", "Coussin", "Fleurs séchées", "Horloge", "Lanterne", "Miroir", "Objet de décoration", "Plaid", "Plante artificielle", "Plateau", "Pot à couvercle", "Sac décoratif", "Sac en feutre", "Support de plante", "Tableau", "Tabouret", "Tapis", "Vase en bois", "Vase en céramique", "Vase en métal", "Vase en verre", "Étagère"] },
];

export const brands: GlamBrand[] = [
  {
    card: "/assets/glam/brand-masiero.jpg",
    credit: "Photo : Masiero",
    groupBy: "collection",
    hero: "/assets/glam/brand-masiero.jpg",
    heroAlt: "Lampes de table Nappe de Masiero sur des tables de restaurant",
    intro:
      "Fabricant italien de luminaires installé près de Venise. Les collections Nappe, Olà, Sound, Chic ou Glasse se découvrent au showroom.",
    name: "Masiero",
    origin: "Édition italienne",
    pricing: "Tarifs sur demande",
    slug: "masiero",
  },
  {
    card: "/assets/glam/brand-ipm.jpg",
    credit: "Photo : Il Pezzo Mancante",
    groupBy: "collection",
    hero: "/assets/glam/brand-ipm.jpg",
    heroAlt: "Lustre Il Pezzo 3 de Il Pezzo Mancante dans une salle à manger",
    intro:
      "Édition italienne. Suspensions, lustres et appliques des séries Il Pezzo 3 et Il Pezzo 12.",
    name: "Il Pezzo Mancante",
    origin: "Édition italienne",
    pricing: "Tarifs sur demande",
    slug: "il-pezzo-mancante",
  },
  {
    card: "/assets/hd/1-1.webp",
    credit: null,
    groupBy: "type",
    hero: null,
    heroAlt: "",
    intro:
      "Marque italienne. Des luminaires sculpturaux en technopolymère, assemblés à la main en Italie.",
    name: "Slamp",
    origin: "Design italien",
    pricing: "Tarifs sur demande",
    slug: "slamp",
  },
  {
    card: "/assets/hd/7-0.webp",
    credit: "Photo : Iris Cristal",
    groupBy: "type",
    hero: "/assets/glam/brand-iris.jpg",
    heroAlt: "Dessin d'un luminaire à l'atelier Iris Cristal",
    intro:
      "Maison espagnole basée à Redován, près d'Alicante. Lustres et suspensions en cristal, réalisés sur commande.",
    name: "Iris Cristal",
    origin: "Maison espagnole",
    pricing: "Sur commande",
    slug: "iris-cristal",
  },
  {
    card: "/assets/hd/2228-0.webp",
    credit: "Photo : Eglo",
    groupBy: "type",
    hero: "/assets/glam/brand-eglo.webp",
    heroAlt: "Suspension Narices d'Eglo : trois cônes laiton devant un mur bleu",
    intro:
      "Marque autrichienne. Tout le catalogue Eglo de GLAM, prix affichés : suspensions, plafonniers, appliques, spots et luminaires d'extérieur.",
    name: "Eglo",
    origin: "Marque autrichienne",
    pricing: "Prix affichés",
    slug: "eglo",
  },
];

export function brandBySlug(slug: string) {
  return brands.find((b) => b.slug === slug);
}

export function priceLabel(p: Pick<GlamProduct, "price" | "brandSlug">) {
  if (p.price) return p.price;
  return p.brandSlug === "iris-cristal" ? "Sur commande" : "Tarifs sur demande";
}

export function toCard(p: GlamProduct): GlamCard {
  const n = p.variants?.length ?? 0;
  const kind =
    p.variantKind === "Taille"
      ? "tailles"
      : p.variantKind === "Diffuseur"
        ? "diffuseurs"
        : "finitions";
  const detail = [p.type, p.finish, n ? `${n} ${kind}` : null]
    .filter(Boolean)
    .join(" · ");
  return {
    brand: p.brand,
    detail,
    id: p.id,
    img: p.images[p.cardImg ?? 0] ?? p.images[0],
    name: p.name,
    price: priceLabel(p),
    slug: p.slug,
  };
}
