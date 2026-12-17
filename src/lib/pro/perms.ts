/** Staff roles and what each one may see or change in the back-office. Shared by server and browser. */

export const STAFF_ROLES = ["admin", "direction", "vendeur"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type Role = "pro" | StaffRole;

export const ROLE_LABEL: Record<StaffRole, string> = {
  admin: "Gérant (accès complet)",
  direction: "Direction (lecture seule)",
  vendeur: "Vendeur showroom",
};

export const ROLE_HINT: Record<StaffRole, string> = {
  admin: "Voit et modifie tout, gère l'équipe et les paramètres.",
  direction: "Consulte les tableaux de bord, les ventes, les stocks et la finance, sans rien modifier.",
  vendeur: "Catalogue, clients, devis, projets et ventes. Ne voit ni les prix d'achat ni la finance.",
};

export type Area =
  | "dashboard"
  | "catalogue"
  | "marques"
  | "crm"
  | "devis"
  | "projets"
  | "stocks"
  | "commandes"
  | "finance"
  | "marketing"
  | "media"
  | "users"
  | "ai"
  | "settings";

const ALL: Area[] = ["dashboard", "catalogue", "marques", "crm", "devis", "projets", "stocks", "commandes", "finance", "marketing", "media", "users", "ai", "settings"];

const VIEW: Record<StaffRole, Area[]> = {
  admin: ALL,
  direction: ["dashboard", "catalogue", "marques", "crm", "devis", "projets", "stocks", "commandes", "finance", "marketing", "media", "ai"],
  vendeur: ["dashboard", "catalogue", "marques", "crm", "devis", "projets", "stocks", "commandes", "media"],
};

const EDIT: Record<StaffRole, Area[]> = {
  admin: ALL,
  direction: [],
  vendeur: ["crm", "devis", "projets", "commandes"],
};

export function isStaff(role: string | null | undefined): role is StaffRole {
  return role === "admin" || role === "direction" || role === "vendeur";
}

export function can(role: string | null | undefined, area: Area, mode: "view" | "edit" = "view") {
  if (!isStaff(role)) return false;
  return (mode === "view" ? VIEW : EDIT)[role].includes(area);
}

/** Purchase costs and margins are hidden from sales staff. */
export function seesCosts(role: string | null | undefined) {
  return role === "admin" || role === "direction";
}
