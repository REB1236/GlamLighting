import { can, type Area } from "@/lib/pro/perms";

export interface MenuEntry {
  area: Area;
  href: string;
  label: string;
  sub: string;
  /** Sub-sections shown as tabs at the top of the page. */
  tabs: [string, string][];
  /** Extra path prefixes that belong to this entry. */
  also?: string[];
}

export const ADMIN_MENU: MenuEntry[] = [
  { area: "dashboard", href: "/pro/admin", label: "Dashboard", sub: "Vue générale et KPI", tabs: [] },
  {
    area: "catalogue",
    href: "/pro/admin/produits",
    label: "Catalogue produits",
    sub: "Produits, collections et catégories",
    tabs: [
      ["/pro/admin/produits", "Produits et prix"],
      ["/pro/admin/categories", "Collections et catégories"],
      ["/pro/admin/tarifs", "Tarifs pros"],
    ],
  },
  { area: "marques", href: "/pro/admin/marques", label: "Marques & designers", sub: "Fabricants et collections", tabs: [] },
  {
    area: "crm",
    href: "/pro/admin/demandes-site",
    label: "CRM & clients",
    sub: "Contacts et prospects",
    tabs: [
      ["/pro/admin/demandes-site", "Demandes du site"],
      ["/pro/admin/rapport-du-soir", "Rapport du soir"],
      ["/pro/admin/prospection", "Prospection"],
      ["/pro/admin/crm", "Contacts et prospects"],
      ["/pro/admin/doublons", "Doublons"],
      ["/pro/admin/relances", "Relances"],
      ["/pro/admin/comptes", "Comptes pros"],
      ["/pro/admin/conseillers", "Conseillers"],
      ["/pro/admin/programme", "Programme partenaires"],
    ],
  },
  {
    area: "devis",
    href: "/pro/admin/devis",
    label: "Devis",
    sub: "Demandes et propositions",
    tabs: [
      ["/pro/admin/devis", "Devis"],
      ["/pro/admin/demandes", "Demandes de service"],
    ],
  },
  { area: "projets", href: "/pro/admin/projets", label: "Projets", sub: "Gestion des projets clients", tabs: [] },
  {
    area: "stocks",
    href: "/pro/admin/stocks",
    label: "Stocks & achats",
    sub: "Inventaires et fournisseurs",
    tabs: [
      ["/pro/admin/stocks", "Inventaire"],
      ["/pro/admin/mouvements", "Mouvements"],
      ["/pro/admin/achats", "Achats"],
      ["/pro/admin/fournisseurs", "Fournisseurs"],
      ["/pro/admin/import", "Import Excel"],
    ],
  },
  {
    area: "commandes",
    href: "/pro/admin/ventes",
    label: "Commandes",
    sub: "Ventes et livraisons",
    tabs: [
      ["/pro/admin/ventes", "Ventes showroom"],
      ["/pro/admin/livraisons", "Livraisons"],
      ["/pro/admin/commandes", "Commandes pros"],
    ],
  },
  {
    area: "finance",
    href: "/pro/admin/finance",
    label: "Finance & reporting",
    sub: "Rentabilité et performances",
    tabs: [
      ["/pro/admin/pilotage", "Pilotage"],
      ["/pro/admin/finance", "Rentabilité"],
      ["/pro/admin/depenses", "Dépenses"],
      ["/pro/admin/reprise", "Reprise des données"],
    ],
  },
  {
    area: "marketing",
    href: "/pro/admin/marketing",
    label: "Marketing & SEO",
    sub: "Campagnes et référencement",
    tabs: [
      ["/pro/admin/marketing", "Campagnes"],
      ["/pro/admin/seo", "Référencement"],
      ["/pro/admin/site", "Page d'accueil"],
      ["/pro/admin/journal", "Journal"],
      ["/pro/admin/journal-audience", "Audience"],
    ],
    also: ["/pro/admin/journal-reglages"],
  },
  {
    area: "media",
    href: "/pro/admin/medias",
    label: "Médiathèque",
    sub: "Photos et documents",
    tabs: [
      ["/pro/admin/medias", "Photos et vidéos"],
      ["/pro/admin/documents", "Documents techniques"],
    ],
  },
  {
    area: "users",
    href: "/pro/admin/utilisateurs",
    label: "Utilisateurs",
    sub: "Accès et permissions",
    tabs: [
      ["/pro/admin/utilisateurs", "Équipe et accès"],
      ["/pro/admin/activite", "Journal d'activité"],
    ],
  },
  { area: "ai", href: "/pro/admin/ia", label: "AI Intelligence", sub: "Analyses et automatisations", tabs: [] },
  { area: "settings", href: "/pro/admin/parametres", label: "Paramètres", sub: "Configuration du système", tabs: [] },
];

const PREFIXES: [string, MenuEntry][] = ADMIN_MENU.flatMap((m) =>
  [m.href, ...m.tabs.map((t) => t[0]), ...(m.also ?? [])].filter((p) => p !== "/pro/admin").map((p) => [p, m] as [string, MenuEntry]),
).sort((a, b) => b[0].length - a[0].length);

/** The menu entry a back-office address belongs to. */
export function entryFor(path: string): MenuEntry | null {
  const p = path.replace(/\/$/, "");
  if (p === "/pro/admin") return ADMIN_MENU[0];
  if (!p.startsWith("/pro/admin/")) return null;
  for (const [prefix, m] of PREFIXES) if (p === prefix || p.startsWith(`${prefix}/`)) return m;
  return null;
}

export function menuFor(role: string) {
  return ADMIN_MENU.filter((m) => can(role, m.area));
}
