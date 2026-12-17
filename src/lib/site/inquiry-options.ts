export const INQUIRY_KINDS = {
  rdv: "Rendez-vous au showroom",
  renseignement: "Devis ou renseignement",
} as const;

export const INQUIRY_STATUS = {
  nouvelle: "Nouvelle",
  en_cours: "En cours",
  traitee: "Traitée",
  spam: "Indésirable",
} as const;

export const SLOTS = {
  matin: "Matin (9h30 – 12h30)",
  apres_midi: "Après-midi (14h – 17h)",
  fin: "Fin de journée (17h – 19h)",
} as const;

export const PROFILES = {
  particulier: "Particulier",
  architecte: "Architecte",
  decorateur: "Décorateur d'intérieur",
  promoteur: "Promoteur",
  hotel: "Hôtel ou restaurant",
  entreprise: "Entreprise",
} as const;
