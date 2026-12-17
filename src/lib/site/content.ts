// Editable content of the public pages. The defaults are the texts and photos the site shipped with;
// the back-office stores changes in the site_content table and they are merged over these defaults.

export interface SceneText {
  kicker: string;
  label: string;
  title: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  tags: string;
}

export interface HomeContent {
  scenes: SceneText[];
  brandsEyebrow: string;
  brandsTitle: string;
  selectionTitle: string;
  selectionIds: number[];
  journalShow: boolean;
  journalTitle: string;
  journalIds: number[];
  servicesTitle: string;
  services: { title: string; text: string }[];
  prosEyebrow: string;
  prosTitle: string;
  prosText: string;
  prosImage: string;
  prosImageAlt: string;
  prosCredit: string;
  showroomEyebrow: string;
  showroomTitle: string;
  address: string;
  hours: string;
  phone: string;
  /** WhatsApp number of the showroom, international format (e.g. 2126…). Empty: no WhatsApp button. */
  whatsapp: string;
  email: string;
  mapsUrl: string;
}

export interface BrandContent {
  slug: string;
  name: string;
  origin: string;
  pricing: string;
  intro: string;
  hero: string;
  heroAlt: string;
  credit: string;
  card: string;
  position: number;
}

export const DEFAULT_HOME: HomeContent = {
  address: "20, rue du 16 Novembre\nAgdal, Rabat",
  brandsEyebrow: "Nos éditeurs",
  brandsTitle: "Les marques au showroom",
  email: "contact@glamlighting.ma",
  hours: "Ouvert de 9h30 à 19h",
  journalIds: [],
  journalShow: true,
  journalTitle: "Inspiration & Journal",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=GLAM+Lighting+20+rue+du+16+Novembre+Agdal+Rabat",
  phone: "05 37 67 02 62",
  whatsapp: "",
  prosCredit: "Photo : Masiero",
  prosEyebrow: "Architectes · Décorateurs · Promoteurs",
  prosImage: "/assets/glam/brand-masiero.jpg",
  prosImageAlt: "Lampes de table Nappe de Masiero sur des tables de restaurant",
  prosText:
    "Projets organisés par espace, tarifs professionnels, fiches techniques, devis et suivi de commande : l'espace pro GLAM vous accompagne du plan à la pose.",
  prosTitle: "Un interlocuteur pour vos projets",
  scenes: [
    {
      body: "Luminaires d'édition italiens et marques européennes, présentés allumés au showroom d'Agdal.",
      ctaHref: "#marques",
      ctaLabel: "Découvrir les marques",
      kicker: "Showroom · Agdal, Rabat",
      label: "Lumière",
      tags: "",
      title: "Pièces de lumière",
    },
    {
      body: "Masiero, Il Pezzo Mancante, Slamp, Iris Cristal et Eglo. Chaque pièce est choisie pour la lumière qu'elle donne autant que pour sa forme.",
      ctaHref: "",
      ctaLabel: "",
      kicker: "",
      label: "Marques",
      tags: "",
      title: "Cinq marques, une sélection",
    },
    {
      body: "Nappe C3 de Masiero, dessinée par Marco Zito : diffuseurs en verre Pyrex et LED intégrée. Au showroom, comparez les finitions avant de choisir.",
      ctaHref: "",
      ctaLabel: "",
      kicker: "",
      label: "Matières",
      tags: "",
      title: "Une pièce se juge allumée",
    },
    {
      body: "L'équipe GLAM vous conseille, installe vos luminaires et assure le suivi.",
      ctaHref: "/produit/886-masiero-suspension-nappe-c3-v90",
      ctaLabel: "Voir la Nappe C3",
      kicker: "",
      label: "Service",
      tags: "Conseil, Installation, Garantie 2 ans",
      title: "Du choix à la pose",
    },
  ],
  selectionIds: [886, 15, 3, 7, 919, 891, 1, 2228],
  selectionTitle: "Notre sélection",
  services: [
    { text: "Choix de la pièce, de la finition et de la température de couleur, sur rendez-vous.", title: "Conseil au showroom" },
    { text: "La pose est assurée par l'équipe GLAM.", title: "Installation" },
    { text: "Partout au Maroc pour les commandes de plus de 40 000 MAD.", title: "Livraison au Maroc" },
    { text: "Garantie 2 ans sur les luminaires, 5 ans sur les ampoules. Réponse du SAV sous 24 h.", title: "Garantie et SAV" },
  ],
  servicesTitle: "Du conseil à l'installation",
  showroomEyebrow: "Le showroom",
  showroomTitle: "Agdal, Rabat",
};

/** Merges stored values over defaults, keeping only known keys with the right type. */
export function mergeHome(stored: unknown): HomeContent {
  const s = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = { ...DEFAULT_HOME };
  for (const [k, def] of Object.entries(DEFAULT_HOME)) {
    const v = s[k];
    if (v === undefined || v === null) continue;
    if (Array.isArray(def) ? Array.isArray(v) : typeof v === typeof def) out[k] = v;
  }
  const home = out as unknown as HomeContent;
  home.scenes = DEFAULT_HOME.scenes.map((d, i) => ({ ...d, ...((home.scenes[i] ?? {}) as Partial<SceneText>) }));
  return home;
}

/** wa.me link for a number typed in any usual Moroccan or international form. */
export function whatsappHref(number: string, text?: string) {
  let d = number.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = `212${d.slice(1)}`;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function telHref(phone: string) {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.startsWith("0") ? `tel:+212${digits.slice(1)}` : `tel:${digits}`;
}
