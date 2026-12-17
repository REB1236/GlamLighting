/**
 * Categories shared by the five brands, built from the product types of the catalogue.
 * A category only appears when it holds products (checked on every page load).
 */
export interface Category {
  slug: string;
  name: string;
  /** Short lead shown on the page and to Google. Factual, no claims. */
  lead: string;
  types: string[];
}

export const CATEGORIES: Category[] = [
  {
    lead: "Suspensions, lustres et suspensions linéaires des cinq maisons présentées au showroom : Masiero, Il Pezzo Mancante, Slamp, Iris Cristal et Eglo.",
    name: "Suspensions et lustres",
    slug: "suspensions",
    types: ["Suspension", "Suspension linéaire", "Lustre"],
  },
  {
    lead: "Plafonniers et modèles applique-plafonnier, pour éclairer une pièce depuis le plafond.",
    name: "Plafonniers",
    slug: "plafonniers",
    types: ["Plafonnier", "Applique et plafonnier"],
  },
  {
    lead: "Appliques murales d'intérieur : lumière d'ambiance, de lecture ou d'accent.",
    name: "Appliques murales",
    slug: "appliques",
    types: ["Applique"],
  },
  {
    lead: "Lampadaires et liseuses sur pied pour le salon, la chambre ou le bureau.",
    name: "Lampadaires",
    slug: "lampadaires",
    types: ["Lampadaire"],
  },
  {
    lead: "Lampes à poser, lampes de bureau et lampes à pince.",
    name: "Lampes de table",
    slug: "lampes-de-table",
    types: ["Lampe de table", "Lampe de bureau", "Lampe à pince"],
  },
  {
    lead: "Spots orientables, encastrés et éclairage sur rail pour mettre en lumière l'architecture d'un lieu.",
    name: "Éclairage architectural",
    slug: "eclairage-architectural",
    types: ["Spot", "Spot encastrable", "Spot sur rail", "Accessoire pour rail"],
  },
  {
    lead: "Appliques, bornes, lampadaires, projecteurs et suspensions pour l'extérieur.",
    name: "Éclairage extérieur",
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
  {
    lead: "Ampoules et sources lumineuses vendues au showroom.",
    name: "Ampoules",
    slug: "ampoules",
    types: ["Ampoule"],
  },
  {
    lead: "Eglo Living : vases, bougeoirs, lanternes, coussins, miroirs, cadres et petit mobilier de décoration, présentés avec les luminaires Eglo.",
    name: "Décoration Eglo Living",
    slug: "living",
    types: ["Assiette décorative", "Bol décoratif", "Bougeoir", "Bougie", "Bougie LED", "Buffet", "Cache-pot", "Cadre photo", "Corbeille", "Coupe", "Coussin", "Fleurs séchées", "Horloge", "Lanterne", "Miroir", "Objet de décoration", "Plaid", "Plante artificielle", "Plateau", "Pot à couvercle", "Sac décoratif", "Sac en feutre", "Support de plante", "Tableau", "Tabouret", "Tapis", "Vase en bois", "Vase en céramique", "Vase en métal", "Vase en verre", "Étagère"],
  },
];

export function categoryOfType(type: string) {
  return CATEGORIES.find((c) => c.types.includes(type)) ?? null;
}

export function categoryBySlug(slug: string) {
  return CATEGORIES.find((c) => c.slug === slug) ?? null;
}
