/**
 * Page metadata in one place: title, description, canonical address, social previews (Open Graph,
 * Twitter) and Schema.org data. All addresses are absolute, on the public domain.
 */
export const SITE = "https://glamlighting.ma";
export const SITE_NAME = "GLAM lighting";
export const DEFAULT_IMAGE = "/assets/glam/og.jpg";
export const DEFAULT_DESCRIPTION =
  "Showroom de luminaires d'édition italiens et de marques européennes à Agdal, Rabat : Masiero, Il Pezzo Mancante, Slamp, Iris Cristal et Eglo. Conseil, installation et SAV.";

export function abs(path: string | null | undefined) {
  if (!path) return `${SITE}${DEFAULT_IMAGE}`;
  if (/^https?:\/\//.test(path)) return path;
  return `${SITE}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Cuts a text at a word boundary, for descriptions. */
export function clip(text: string, max = 158) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).replace(/[,;:.\s]+$/, "")}…`;
}

/** "Title | GLAM lighting", shortened when Google would cut it (about 65 characters). */
export function pageTitle(title: string, suffix = SITE_NAME) {
  const full = `${title} | ${suffix}`;
  if (full.length <= 65) return full;
  const short = `${title} | ${SITE_NAME}`;
  if (suffix !== SITE_NAME && short.length <= 65) return short;
  return title.length <= 65 ? title : clip(title, 65);
}

interface SeoInput {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  imageAlt?: string;
  type?: "website" | "article" | "product";
  noindex?: boolean;
  jsonLd?: unknown[];
}

export function seo({ title, description, path, image, imageAlt, type = "website", noindex, jsonLd }: SeoInput) {
  const url = abs(path);
  const img = abs(image ?? DEFAULT_IMAGE);
  const desc = clip(description);
  return {
    links: [{ href: url, rel: "canonical" }],
    meta: [
      { title },
      { content: desc, name: "description" },
      ...(noindex ? [{ content: "noindex, follow", name: "robots" }] : []),
      { content: title, property: "og:title" },
      { content: desc, property: "og:description" },
      { content: url, property: "og:url" },
      { content: type === "product" ? "product" : type, property: "og:type" },
      { content: SITE_NAME, property: "og:site_name" },
      { content: "fr_MA", property: "og:locale" },
      { content: img, property: "og:image" },
      ...(imageAlt ? [{ content: imageAlt, property: "og:image:alt" }] : []),
      { content: "summary_large_image", name: "twitter:card" },
      { content: title, name: "twitter:title" },
      { content: desc, name: "twitter:description" },
      { content: img, name: "twitter:image" },
    ],
    scripts: (jsonLd ?? []).map((data) => ({ children: JSON.stringify(data).replace(/</g, "\\u003c"), type: "application/ld+json" })),
  };
}

/* ---------- Schema.org ---------- */

export const ORG_ID = `${SITE}/#organization`;
export const WEBSITE_ID = `${SITE}/#website`;

export function organizationLd(c: { address: string; phone: string; email: string; city?: string }) {
  const lines = c.address.split("\n").map((l) => l.trim()).filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@id": ORG_ID,
    "@type": ["Organization", "Store"],
    address: {
      "@type": "PostalAddress",
      addressCountry: "MA",
      addressLocality: "Rabat",
      streetAddress: lines[0] ?? c.address,
    },
    email: c.email || undefined,
    image: abs(DEFAULT_IMAGE),
    legalName: "GLAM lighting SARL",
    logo: abs("/assets/glam/logo-on-nuit.png"),
    name: SITE_NAME,
    // Showroom hours as given by the manager (Dec. 2026): Monday to Saturday, 9:30 to 19:00. Update here if they change.
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        closes: "19:00",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        opens: "09:30",
      },
    ],
    sameAs: ["https://www.instagram.com/glamlightingmaroc/"],
    slogan: "Illuminate your life",
    telephone: c.phone ? `+212${c.phone.replace(/\D/g, "").replace(/^0/, "")}` : undefined,
    url: SITE,
  };
}

export function websiteLd() {
  return {
    "@context": "https://schema.org",
    "@id": WEBSITE_ID,
    "@type": "WebSite",
    inLanguage: "fr-MA",
    name: SITE_NAME,
    potentialAction: {
      "@type": "SearchAction",
      "query-input": "required name=q",
      target: { "@type": "EntryPoint", urlTemplate: `${SITE}/recherche?q={q}` },
    },
    publisher: { "@id": ORG_ID },
    url: SITE,
  };
}

export function webPageLd(o: { path: string; name: string; description: string; type?: string }) {
  return {
    "@context": "https://schema.org",
    "@type": o.type ?? "WebPage",
    description: clip(o.description),
    inLanguage: "fr-MA",
    isPartOf: { "@id": WEBSITE_ID },
    name: o.name,
    url: abs(o.path),
  };
}

export function breadcrumbLd(items: [string, string][]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", item: abs(path), name, position: i + 1 })),
  };
}
