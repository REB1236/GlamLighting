import { can, type Area, type StaffRole } from "@/lib/pro/perms";

export interface MenuTab {
  /** Right needed to open the page: it is what protects the address, whatever the menu shows. */
  area: Area;
  href: string;
  label: string;
  /** Shown only to these roles (the page itself stays protected by its area). */
  roles?: StaffRole[];
}

export interface MenuEntry {
  label: string;
  sub: string;
  /** Pages of the section, shown as tabs at the top. The first one the person may open is the link of the menu. */
  tabs: MenuTab[];
  /** Shown only to these roles. */
  roles?: StaffRole[];
  /** Section kept but not used yet: listed under « Autres modules ». */
  later?: boolean;
}

export const ADMIN_MENU: MenuEntry[] = [
  { label: "Accueil", sub: "Chiffres et alertes", tabs: [{ area: "dashboard", href: "/pro/admin", label: "Accueil" }] },
  {
    label: "Prospection",
    sub: "Appels du jour et relances",
    tabs: [
      { area: "crm", href: "/pro/admin/prospection", label: "Appels du jour" },
      { area: "crm", href: "/pro/admin/prospection/recovery", label: "Anciens clients", roles: ["admin", "direction"] },
      { area: "crm", href: "/pro/admin/prospection/equipe", label: "Équipe et import", roles: ["admin", "direction"] },
      { area: "crm", href: "/pro/admin/prospection/strategiques", label: "Clients stratégiques", roles: ["admin"] },
    ],
  },
  { label: "Rapport du soir", sub: "Ventes et passages du jour", tabs: [{ area: "crm", href: "/pro/admin/rapport-du-soir", label: "Rapport du soir" }] },
  {
    label: "Clients",
    sub: "Demandes et contacts",
    tabs: [
      { area: "crm", href: "/pro/admin/demandes-site", label: "Demandes du site" },
      { area: "crm", href: "/pro/admin/crm", label: "Contacts" },
      { area: "crm", href: "/pro/admin/score", label: "Score" },
      { area: "crm", href: "/pro/admin/relances", label: "Relances" },
      { area: "crm", href: "/pro/admin/comptes", label: "Comptes pros", roles: ["admin", "direction"] },
      { area: "crm", href: "/pro/admin/doublons", label: "Doublons", roles: ["admin"] },
    ],
  },
  {
    label: "Ventes",
    sub: "Commandes et livraisons",
    tabs: [
      { area: "commandes", href: "/pro/admin/ventes", label: "Ventes showroom" },
      { area: "commandes", href: "/pro/admin/livraisons", label: "Livraisons" },
    ],
  },
  {
    label: "Produits & stock",
    sub: "Catalogue, marques, inventaire",
    tabs: [
      { area: "catalogue", href: "/pro/admin/produits", label: "Produits et prix" },
      { area: "stocks", href: "/pro/admin/stocks", label: "Inventaire" },
      { area: "marques", href: "/pro/admin/marques", label: "Marques" },
      { area: "catalogue", href: "/pro/admin/categories", label: "Collections", roles: ["admin", "direction"] },
      { area: "stocks", href: "/pro/admin/mouvements", label: "Mouvements", roles: ["admin", "direction"] },
    ],
  },
  {
    label: "Finance",
    sub: "Pilotage et rentabilité",
    tabs: [
      { area: "finance", href: "/pro/admin/pilotage", label: "Pilotage" },
      { area: "finance", href: "/pro/admin/finance", label: "Rentabilité" },
    ],
  },
  {
    label: "Site & marketing",
    sub: "Accueil, journal, Google, photos",
    roles: ["admin"],
    tabs: [
      { area: "marketing", href: "/pro/admin/site", label: "Page d'accueil" },
      { area: "marketing", href: "/pro/admin/journal", label: "Journal" },
      { area: "marketing", href: "/pro/admin/journal-audience", label: "Audience" },
      { area: "marketing", href: "/pro/admin/seo", label: "Référencement" },
      { area: "media", href: "/pro/admin/medias", label: "Photos et vidéos" },
    ],
  },
  { label: "Assistant IA", sub: "Questions sur vos chiffres", tabs: [{ area: "ai", href: "/pro/admin/ia", label: "Assistant IA" }] },
  {
    label: "Réglages",
    sub: "Équipe, accès, imports",
    roles: ["admin"],
    tabs: [
      { area: "users", href: "/pro/admin/utilisateurs", label: "Équipe et accès" },
      { area: "users", href: "/pro/admin/activite", label: "Journal d'activité" },
      { area: "finance", href: "/pro/admin/reprise", label: "Reprise ERP" },
      { area: "stocks", href: "/pro/admin/import", label: "Import Excel" },
      { area: "settings", href: "/pro/admin/parametres", label: "Paramètres" },
    ],
  },
  {
    label: "Devis",
    sub: "Demandes et propositions",
    later: true,
    tabs: [
      { area: "devis", href: "/pro/admin/devis", label: "Devis" },
      { area: "devis", href: "/pro/admin/demandes", label: "Demandes de service" },
    ],
  },
  { label: "Projets", sub: "Projets des clients pros", later: true, tabs: [{ area: "projets", href: "/pro/admin/projets", label: "Projets" }] },
  { label: "Commandes pros", sub: "Commandes de l'espace pro", later: true, tabs: [{ area: "commandes", href: "/pro/admin/commandes", label: "Commandes pros" }] },
  { label: "Documents techniques", sub: "Fiches et notices", later: true, tabs: [{ area: "media", href: "/pro/admin/documents", label: "Documents techniques" }] },
  {
    label: "Programme pro",
    sub: "Tarifs, conseillers, niveaux",
    later: true,
    roles: ["admin"],
    tabs: [
      { area: "catalogue", href: "/pro/admin/tarifs", label: "Tarifs pros" },
      { area: "crm", href: "/pro/admin/programme", label: "Programme partenaires" },
      { area: "crm", href: "/pro/admin/conseillers", label: "Conseillers" },
    ],
  },
  {
    label: "Achats",
    sub: "Commandes fournisseurs",
    later: true,
    roles: ["admin", "direction"],
    tabs: [
      { area: "stocks", href: "/pro/admin/achats", label: "Achats" },
      { area: "stocks", href: "/pro/admin/fournisseurs", label: "Fournisseurs" },
    ],
  },
  { label: "Dépenses", sub: "Charges du magasin", later: true, tabs: [{ area: "finance", href: "/pro/admin/depenses", label: "Dépenses" }] },
  { label: "Campagnes", sub: "Actions marketing", later: true, roles: ["admin"], tabs: [{ area: "marketing", href: "/pro/admin/marketing", label: "Campagnes" }] },
];

/** Pages reached from another page, without a tab of their own. */
const HIDDEN: MenuTab[] = [{ area: "marketing", href: "/pro/admin/journal-reglages", label: "Réglages du journal" }];

const PAGES: { entry: MenuEntry | null; tab: MenuTab }[] = [
  ...ADMIN_MENU.flatMap((entry) => entry.tabs.map((tab) => ({ entry, tab }))),
  ...HIDDEN.map((tab) => ({ entry: ADMIN_MENU.find((e) => e.label === "Site & marketing") ?? null, tab })),
].sort((a, b) => b.tab.href.length - a.tab.href.length);

function pageFor(path: string) {
  const p = path.replace(/\/$/, "");
  return PAGES.find(({ tab }) => p === tab.href || (tab.href !== "/pro/admin" && p.startsWith(`${tab.href}/`))) ?? null;
}

/** The menu entry a back-office address belongs to. */
export function entryFor(path: string): MenuEntry | null {
  return pageFor(path)?.entry ?? null;
}

/** The right needed to open a back-office address. */
export function areaFor(path: string): Area | null {
  return pageFor(path)?.tab.area ?? null;
}

const allowed = (role: string, roles?: StaffRole[]) => !roles || roles.includes(role as StaffRole);

/** The pages of a section this role sees as tabs. */
export function tabsFor(role: string, entry: MenuEntry): MenuTab[] {
  return entry.tabs.filter((t) => can(role, t.area) && allowed(role, t.roles));
}

export function menuFor(role: string) {
  const seen = ADMIN_MENU.filter((m) => allowed(role, m.roles) && tabsFor(role, m).length > 0);
  return { later: seen.filter((m) => m.later), main: seen.filter((m) => !m.later) };
}
