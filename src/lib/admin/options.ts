/** Choice lists used by the management screens. Shared by server and browser. */

export const CONTACT_KINDS = {
  particulier: "Particulier",
  architecte: "Architecte",
  decorateur: "Décorateur d'intérieur",
  promoteur: "Promoteur",
  hotel: "Hôtel ou restaurant",
  entreprise: "Entreprise",
  autre: "Autre",
} as const;

export const CONTACT_STATUS = {
  prospect: "Prospect",
  client: "Client",
  inactif: "Inactif",
} as const;

export const CONTACT_SOURCES = {
  showroom: "Visite du showroom",
  site: "Site internet",
  instagram: "Instagram",
  facebook: "Facebook",
  whatsapp: "WhatsApp",
  recommandation: "Recommandation",
  salon: "Salon ou événement",
  campagne: "Campagne",
  prospection: "Prospection commerciale",
  partenaire_artco: "Partenaire ARTCO",
  partenaire_corner: "Partenaire Corner Living",
  autre: "Autre",
} as const;

export const NOTE_KINDS = {
  note: "Note",
  appel: "Appel",
  visite: "Visite showroom",
  whatsapp: "WhatsApp",
  email: "E-mail",
  rdv: "Rendez-vous",
} as const;

export const MOVE_KINDS = {
  entree: "Entrée",
  sortie: "Sortie",
  vente: "Vente",
  achat: "Réception d'achat",
  ajustement: "Correction",
  inventaire: "Inventaire",
  retour: "Retour client",
} as const;

export const PURCHASE_STATUS = {
  brouillon: "Brouillon",
  commandee: "Commandée",
  partielle: "Reçue en partie",
  recue: "Reçue",
  annulee: "Annulée",
} as const;

export const SALE_STATUS = {
  payee: "Payée",
  acompte: "Acompte versé",
  a_payer: "À encaisser",
  annulee: "Annulée",
  transfert: "Interne au groupe (hors CA)",
} as const;

export const SALE_CHANNELS = {
  showroom: "Showroom",
  pro: "Client pro",
  telephone: "Téléphone / WhatsApp",
  site: "Site internet",
  autre: "Autre",
} as const;

export const PAYMENTS = {
  especes: "Espèces",
  carte: "Carte bancaire",
  virement: "Virement",
  cheque: "Chèque",
  mixte: "Plusieurs moyens",
  credit: "Paiement différé",
} as const;

export const DELIVERY = {
  emportee: "Emportée par le client",
  a_livrer: "À livrer",
  a_poser: "À livrer et poser",
  livree: "Livrée",
} as const;

export const EXPENSE_CATEGORIES = {
  loyer: "Loyer",
  salaires: "Salaires et charges sociales",
  electricite: "Électricité, eau, internet",
  marketing: "Marketing et publicité",
  transport: "Transport et livraison",
  douane: "Douane et transit",
  pose: "Pose et installation",
  fournitures: "Fournitures et entretien",
  honoraires: "Comptable et honoraires",
  impots: "Impôts et taxes",
  banque: "Frais bancaires",
  autre: "Autre",
} as const;

export const CAMPAIGN_CHANNELS = {
  instagram: "Instagram",
  facebook: "Facebook",
  google: "Google",
  emailing: "E-mailing / newsletter",
  whatsapp: "WhatsApp",
  evenement: "Événement showroom",
  salon: "Salon",
  presse: "Presse",
  partenariat: "Partenariat",
  autre: "Autre",
} as const;

export const CAMPAIGN_STATUS = {
  prevue: "Prévue",
  en_cours: "En cours",
  terminee: "Terminée",
} as const;

export function keysOf<T extends Record<string, string>>(o: T) {
  return Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
}

/** TVA marocaine standard, utilisée pour passer du TTC au HT. */
export const DEFAULT_VAT = 20;
