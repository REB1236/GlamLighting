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
  catalogue_demande: "Catalogue demandé",
  devis_demande: "Devis demandé",
  rdv: "Rendez-vous",
  relance: "Relance envoyée",
  deja_equipe: "Déjà équipé",
  mauvais_interlocuteur: "Mauvais interlocuteur",
  pas_interesse: "Pas intéressé",
  mauvais_numero: "Mauvais numéro",
  stop: "Ne plus appeler",
} as const;

/** Follow-up sequence after a first positive call (J0): days after that call. */
export const FOLLOWUP_DAYS = [2, 7, 15, 30] as const;

/** Stages where the follow-up sequence runs. */
export const SEQUENCE_STAGES = ["interesse", "devis"] as const;

/** Source label of the dormant professional clients put back in the queue. */
export const RECOVERY_SOURCE = "Revenue Recovery";

export const CHANNELS = {
  whatsapp: "WhatsApp",
  email: "E-mail",
  appel: "Appel",
} as const;

/** Stages still in the call queue. */
export const OPEN_STAGES = ["a_appeler", "a_rappeler", "interesse", "rdv", "devis"] as const;

/** After this many unanswered calls the prospect leaves the queue. */
export const MAX_ATTEMPTS = 4;

/** Source label of the strategic clients activated by an administrator. */
export const STRATEGIC_SOURCE = "Client stratégique";
