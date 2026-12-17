/** Sort choices of the back-office lists. The first entry is each list's default order. */
export const SALE_SORTS = {
  recent: "Plus récentes",
  ancien: "Plus anciennes",
  montant_desc: "Montant décroissant",
  montant_asc: "Montant croissant",
  du_desc: "Reste à encaisser décroissant",
  client: "Client (A → Z)",
} as const;

export const CONTACT_SORTS = {
  recent: "Activité la plus récente",
  ancien: "Activité la plus ancienne",
  achat_recent: "Dernier achat le plus récent",
  ca_desc: "Achats décroissants",
  ca_asc: "Achats croissants",
  nom: "Nom (A → Z)",
} as const;

export const PRODUCT_SORTS = {
  defaut: "Ordre du catalogue",
  recent: "Plus récents",
  prix_desc: "Prix décroissant",
  prix_asc: "Prix croissant",
  stock_desc: "Stock décroissant",
  nom: "Nom (A → Z)",
} as const;

export const STOCK_SORTS = {
  nom: "Désignation (A → Z)",
  recent: "Mis à jour récemment",
  qty_desc: "Quantité décroissante",
  qty_asc: "Quantité croissante",
  prix_desc: "Prix décroissant",
  prix_asc: "Prix croissant",
} as const;

export const PRICE_SORTS = {
  defaut: "Ordre du catalogue",
  prix_desc: "Prix public décroissant",
  prix_asc: "Prix public croissant",
  nom: "Nom (A → Z)",
} as const;

/** Sorts a copy of a list on one value; missing values always go last. */
export function sortList<T>(list: T[], value: (x: T) => number | string | null | undefined, dir: 1 | -1): T[] {
  const coll = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
  return [...list].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
    return coll.compare(String(x), String(y)) * dir;
  });
}
