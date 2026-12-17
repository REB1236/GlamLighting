import { useMatch } from "@tanstack/react-router";

import { brands } from "@/glam-catalog";
import { CATEGORIES } from "@/lib/categories";
import { DEFAULT_HOME } from "@/lib/site/content";

export interface SiteChrome {
  brands: { name: string; slug: string }[];
  categories: { count: number; name: string; slug: string }[];
  contact: { address: string; email: string; hours: string; mapsUrl: string; phone: string; whatsapp: string };
}

const FALLBACK: SiteChrome = {
  brands: brands.map((b) => ({ name: b.name, slug: b.slug })),
  categories: CATEGORIES.map((c) => ({ count: 1, name: c.name, slug: c.slug })),
  contact: {
    address: DEFAULT_HOME.address,
    email: DEFAULT_HOME.email,
    hours: DEFAULT_HOME.hours,
    mapsUrl: DEFAULT_HOME.mapsUrl,
    phone: DEFAULT_HOME.phone,
    whatsapp: DEFAULT_HOME.whatsapp,
  },
};

/** Brands, categories and contact details loaded once by the root route (fallback: built-in values). */
export function useSiteChrome(): SiteChrome {
  const m = useMatch({ from: "__root__", shouldThrow: false });
  return (m?.loaderData as SiteChrome | undefined) ?? FALLBACK;
}
