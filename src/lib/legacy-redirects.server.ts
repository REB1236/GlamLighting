// Old PrestaShop site (glamlighting.ma/fr/..., /ar/...): pages that have a counterpart (product, brand,
// category, contact, legal) are redirected for good (301) so their Google credit moves to the new page.
// Everything else (filters, sorting, cart, account, modules, old files, removed products) answers
// 410 Gone, so Google drops it quickly instead of crawling it again.
export const GONE = "__gone__";

/** Query parameters of the old shop's filtered, sorted or paginated listings. */
const OLD_LISTING_PARAMS = ["q", "resultsPerPage", "order", "orderby", "orderway", "page", "n", "p", "selected_filters", "from-xhr"];

/** Old PrestaShop file folders (images, modules, theme, uploads…); the new site serves files only from /assets/. */
const OLD_FILES = /^\/(img|modules|themes|upload|download|cache|override|translations|mails|pdf|js|css|tools|classes|controllers|config|admin[^/]*|app|var|vendor)(\/|$)/;
const BRANDS: Record<string, string> = {
  eglo: "eglo",
  iris: "iris-cristal",
  "iris-cristal": "iris-cristal",
  "il-pezzo": "il-pezzo-mancante",
  "il-pezzo-mancante": "il-pezzo-mancante",
  masiero: "masiero",
  slamp: "slamp",
};

/** Words of an old category address → new shared category. */
const CATEGORY_WORDS: [RegExp, string][] = [
  [/exterieur|outdoor|jardin|borne|terrasse/, "exterieur"],
  [/suspension|lustre/, "suspensions"],
  [/plafonnier/, "plafonniers"],
  [/applique/, "appliques"],
  [/lampadaire/, "lampadaires"],
  [/lampe|chevet|bureau|poser/, "lampes-de-table"],
  [/spot|encastr|rail|technique|architect/, "eclairage-architectural"],
  [/ampoule/, "ampoules"],
];

function brandFrom(text: string) {
  const key = Object.keys(BRANDS)
    .sort((a, b) => b.length - a.length)
    .find((k) => text.includes(k));
  return key ? BRANDS[key] : null;
}

export async function legacyRedirect(url: URL): Promise<string | null> {
  if (OLD_FILES.test(url.pathname.toLowerCase())) return GONE;
  let p: string;
  try {
    p = decodeURIComponent(url.pathname).toLowerCase();
  } catch {
    p = url.pathname.toLowerCase();
  }
  if (p === "/en" || p === "/ar" || p === "/fr") return "/";
  // Duplicate catalogue pages removed: /produit/183-… or /fiche/183-… go to the piece that was kept.
  const merged = p.match(/^\/(produit|fiche)\/(\d+)-/);
  if (merged) {
    const { MERGED_PRODUCTS, productById } = await import("./catalog.server");
    const keep = MERGED_PRODUCTS[Number(merged[2])];
    const kept = keep ? productById(keep) : null;
    if (kept) return `/${merged[1]}/${kept.slug}`;
  }
  const old = /^\/(fr|ar|en)\//.test(p) || p.startsWith("/index.php") || (p.endsWith(".html") && !p.startsWith("/assets/"));
  if (!old) return null;

  const idParam = url.searchParams.get("id_product");
  const product = p.match(/\/(\d+)-[^/]*\.html$/) ?? (idParam ? [idParam, idParam] : null);
  if (product) {
    const { productById } = await import("./catalog.server");
    const found = productById(Number(product[1]));
    return found ? `/produit/${found.slug}` : GONE;
  }

  const rest = p.replace(/^\/(fr|ar|en)/, "");
  // Old searches and filtered, sorted or paginated listings have no lasting value.
  if (/^\/(recherche|search)/.test(rest) || url.searchParams.has("s") || url.searchParams.has("search_query")) return GONE;
  if (OLD_LISTING_PARAMS.some((k) => url.searchParams.has(k))) return GONE;
  if (rest === "" || rest === "/") return "/";
  if (/^\/\d+-tous-les-produits\/?$/.test(rest)) return "/categories";
  if (/^\/(nous-contacter|contactez-nous|contact)/.test(rest)) return "/contact";
  if (/mentions-legales|conditions|cgv/.test(rest)) return "/mentions-legales";
  if (/confidentialit|donnees-personnelles|privacy/.test(rest)) return "/confidentialite";
  if (/^\/(brand|marque|marques|fabricant|fabricants|manufacturer)(\/|$)/.test(rest) || /^\/\d+_/.test(rest)) {
    const b = brandFrom(rest);
    return b ? `/marques/${b}` : "/marques";
  }
  const b = brandFrom(rest);
  if (b) return `/marques/${b}`;
  const cat = CATEGORY_WORDS.find(([re]) => re.test(rest));
  if (cat) return `/categories/${cat[1]}`;
  // Cart, account, login, modules, old information pages…: gone.
  return GONE;
}
