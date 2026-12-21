/** Prospecting choice lists, shared by server and browser. */

export const PROSPECT_STAGES = {
  a_appeler: "À appeler",
  a_rappeler: "À rappeler",
  interesse: "Intéressé",
  rdv: "Rendez-vous pris",
  devis: "Devis en cours",
  gagne: "Devenu client",
  perdu: "Pas intéressé",
  stop: "Ne plus appeler",
} as const;

export const CALL_OUTCOMES = {
  pas_repondu: "Pas de réponse",
  rappeler: "Rappeler",
  interesse: "Intéressé",
  rdv: "Rendez-vous",
  pas_interesse: "Pas intéressé",
  mauvais_numero: "Mauvais numéro",
  stop: "Ne plus appeler",
} as const;

export const CHANNELS = {
  whatsapp: "WhatsApp",
  email: "E-mail",
  appel: "Appel",
} as const;

/** Stages still in the call queue. */
export const OPEN_STAGES = ["a_appeler", "a_rappeler", "interesse", "rdv", "devis"] as const;

/** After this many unanswered calls the prospect leaves the queue. */
export const MAX_ATTEMPTS = 4;
