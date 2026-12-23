/**
 * Call scripts and follow-up messages for the sales team, one set per target.
 * Only facts confirmed by the manager or already published on glamlighting.ma (Dec. 2026):
 * showroom in Agdal (Mon–Sat 9:30–19:00), five lighting houses, professional prices, technical sheets and catalogues,
 * made-to-order pieces, project study, installation by the GLAM team, delivery across Morocco above 40,000 MAD,
 * 2-year warranty on fixtures and 5 years on bulbs. Edit here if the offer changes.
 *
 * Placeholders filled in at use: {contact} (first name or "Madame, Monsieur"), {societe}, {commercial}, {tel}, {email}.
 */

export type Segment = "architecte" | "decorateur" | "hotel" | "promoteur" | "entreprise" | "autre";

export interface Script {
  label: string;
  /** Why this target matters, shown at the top of the card. */
  angle: string;
  opener: string;
  questions: string[];
  pitch: string[];
  objections: [string, string][];
  close: string;
  /** Follow-up channel suggested by default for this target. */
  channel: "whatsapp" | "email" | "appel";
  whatsapp: string;
  emailSubject: string;
  emailBody: string;
}

const SITE = "https://glamlighting.ma";
const PROS = `${SITE}/professionnels`;
const SHOWROOM = "20, rue du 16 Novembre, Agdal, Rabat (du lundi au samedi, 9h30–19h)";

const COMMON_OBJECTIONS: [string, string][] = [
  [
    "« Envoyez-moi plutôt un message / un e-mail. »",
    "Bien sûr. Je vous envoie tout de suite notre présentation pros et le lien vers nos marques. Je peux vous rappeler jeudi pour savoir ce qui vous intéresse ? (→ bouton « Intéressé », puis fixer la date de rappel)",
  ],
  [
    "« Je n'ai pas le temps maintenant. »",
    "Je comprends. Quel moment vous arrange le mieux pour que je vous rappelle, deux minutes suffisent ? (→ bouton « Rappeler » avec la date donnée)",
  ],
  [
    "« Nous avons déjà nos fournisseurs. »",
    "C'est normal, et l'idée n'est pas de tout changer. Beaucoup de professionnels viennent chez nous pour des pièces qu'ils ne trouvent pas ailleurs au Maroc, ou pour un projet précis. Je vous envoie la présentation pour l'avoir sous la main ?",
  ],
  [
    "« C'est trop cher. »",
    "Nous avons un tarif professionnel, et une gamme large : des maisons italiennes d'édition jusqu'à Eglo, plus accessible. Le mieux est de partir d'un projet concret, je vous prépare une sélection et un devis.",
  ],
  [
    "« Ne m'appelez plus. »",
    "Très bien, je vous retire de notre liste tout de suite. Bonne journée. (→ bouton « Ne plus appeler », obligatoire)",
  ],
];

const SIGN = "\n\n{commercial}\nGLAM lighting · {tel}\n" + SITE;

export const SCRIPTS: Record<Segment, Script> = {
  architecte: {
    label: "Architecte",
    angle: "Prescripteur : un architecte convaincu revient à chaque projet et entraîne ses clients au showroom.",
    opener:
      "Bonjour {contact}, {commercial} de GLAM lighting, le showroom de luminaires d'Agdal à Rabat. Je vous appelle parce que nous travaillons avec les architectes sur l'éclairage décoratif de leurs projets. Vous avez deux minutes ?",
    questions: [
      "Sur quels types de projets travaillez-vous en ce moment : villas, appartements, bureaux, hôtellerie ?",
      "Comment choisissez-vous les luminaires aujourd'hui : c'est vous ou le client final ?",
      "Avez-vous un projet en cours où l'éclairage décoratif n'est pas encore choisi ?",
    ],
    pitch: [
      "Cinq maisons présentées allumées au showroom : Masiero, Il Pezzo Mancante, Slamp, Iris Cristal et Eglo.",
      "Un tarif professionnel, et les fiches techniques de chaque pièce pour vos dossiers.",
      "Commande sur mesure : finitions, dimensions, modèles hors stock commandés auprès des fabricants.",
      "Étude de projet sur plans, pièce par pièce, puis installation par l'équipe GLAM.",
    ],
    objections: COMMON_OBJECTIONS,
    close:
      "Le plus simple, c'est de passer au showroom voir les pièces allumées, avec vos plans si vous avez un projet. Quel jour vous arrange cette semaine ou la semaine prochaine ?",
    channel: "whatsapp",
    whatsapp:
      "Bonjour {contact}, c'est {commercial} de GLAM lighting, suite à notre appel.\n\nVoici notre offre pour les architectes (tarif pro, fiches techniques, sur mesure, étude de projet) : " +
      PROS +
      "\n\nShowroom : " +
      SHOWROOM +
      "\n\nJe reste à votre disposition pour une sélection sur vos plans.",
    emailSubject: "GLAM lighting – luminaires pour vos projets d'architecture",
    emailBody:
      "Bonjour {contact},\n\nMerci pour notre échange. Comme convenu, voici notre offre pour les architectes :\n\n" +
      "– cinq maisons présentées au showroom : Masiero, Il Pezzo Mancante, Slamp, Iris Cristal et Eglo ;\n" +
      "– un tarif professionnel et les fiches techniques de chaque pièce ;\n" +
      "– la commande sur mesure (finitions, dimensions, modèles hors stock) ;\n" +
      "– une étude de projet sur plans, puis l'installation par notre équipe.\n\n" +
      "Tout est présenté ici : " +
      PROS +
      "\n\nVous pouvez aussi ouvrir votre compte professionnel pour retrouver les fiches techniques, vos devis et le suivi de vos commandes : " +
      SITE +
      "/pro/inscription\n\nLe showroom vous accueille au " +
      SHOWROOM +
      ". Je serai ravi de vous y recevoir avec vos plans.\n\nBien cordialement," +
      SIGN,
  },
  decorateur: {
    label: "Décorateur d'intérieur",
    angle: "Choisit les pièces avec ses clients : il a besoin de belles pièces à montrer et d'un partenaire fiable.",
    opener:
      "Bonjour {contact}, {commercial} de GLAM lighting, le showroom de luminaires d'Agdal à Rabat. Nous accompagnons les décorateurs dans le choix des luminaires de leurs projets. Vous avez deux minutes ?",
    questions: [
      "Quel style de projets faites-vous le plus en ce moment ?",
      "Où trouvez-vous vos luminaires aujourd'hui ? Il vous manque parfois des pièces fortes ?",
      "Vos clients viennent-ils choisir avec vous en showroom ?",
    ],
    pitch: [
      "Des pièces d'édition italiennes et européennes, à voir allumées au showroom avec vos clients.",
      "Un tarif professionnel, les catalogues et les photos des pièces pour vos présentations.",
      "Le sur mesure : finitions et dimensions adaptées à votre projet.",
      "Pose assurée par l'équipe GLAM, garantie 2 ans sur les luminaires.",
    ],
    objections: COMMON_OBJECTIONS,
    close: "Venez découvrir les pièces au showroom, seul ou avec un client. Quel jour vous conviendrait ?",
    channel: "whatsapp",
    whatsapp:
      "Bonjour {contact}, c'est {commercial} de GLAM lighting, suite à notre appel.\n\nNotre offre pour les décorateurs (tarif pro, catalogues, sur mesure) : " +
      PROS +
      "\n\nLes pièces sont à voir allumées au showroom : " +
      SHOWROOM +
      ". Vous pouvez venir avec vos clients.",
    emailSubject: "GLAM lighting – des pièces de lumière pour vos projets de décoration",
    emailBody:
      "Bonjour {contact},\n\nMerci pour notre échange. Voici ce que GLAM lighting propose aux décorateurs :\n\n" +
      "– des pièces d'édition italiennes et européennes (Masiero, Il Pezzo Mancante, Slamp, Iris Cristal, Eglo), à voir allumées au showroom ;\n" +
      "– un tarif professionnel, les catalogues et les photos pour vos présentations clients ;\n" +
      "– la commande sur mesure, la pose par notre équipe et une garantie de 2 ans sur les luminaires.\n\n" +
      "Tout est présenté ici : " +
      PROS +
      "\n\nNous vous accueillons, seul ou avec vos clients, au " +
      SHOWROOM +
      ".\n\nBien cordialement," +
      SIGN,
  },
  hotel: {
    label: "Hôtel ou restaurant",
    angle: "Projets de rénovation et d'ouverture : volumes importants, besoin de fiabilité, de délais et de garantie.",
    opener:
      "Bonjour, {commercial} de GLAM lighting, le showroom de luminaires d'Agdal à Rabat. Je souhaiterais parler à la personne qui s'occupe des travaux ou de l'aménagement de l'établissement, s'il vous plaît.",
    questions: [
      "Avez-vous une rénovation, une extension ou une ouverture prévue dans les prochains mois ?",
      "Qui décide de l'aménagement : la direction, un architecte, un décorateur ?",
      "Quels espaces sont concernés : salle, hall, chambres, terrasse ?",
    ],
    pitch: [
      "Suspensions, appliques et éclairage extérieur pour les halls, salles, chambres et terrasses.",
      "Un tarif professionnel et une étude de projet, espace par espace.",
      "Installation par l'équipe GLAM, livraison partout au Maroc au-delà de 40 000 MAD.",
      "Garantie 2 ans sur les luminaires, 5 ans sur les ampoules, SAV réactif.",
    ],
    objections: [
      [
        "« Ce n'est pas moi qui m'en occupe. »",
        "Pouvez-vous me donner le nom et l'e-mail de la bonne personne ? Je lui envoie notre présentation de votre part. (→ noter le nom, puis « Intéressé » avec e-mail)",
      ],
      ...COMMON_OBJECTIONS,
    ],
    close: "Je vous propose de vous envoyer notre présentation, puis de venir voir les pièces au showroom ou que nous passions voir les espaces. Qu'est-ce qui vous arrange ?",
    channel: "email",
    whatsapp:
      "Bonjour {contact}, c'est {commercial} de GLAM lighting, suite à notre appel.\n\nNotre offre pour les hôtels et restaurants (tarif pro, étude de projet, installation, garantie) : " +
      PROS +
      "\n\nShowroom : " +
      SHOWROOM,
    emailSubject: "GLAM lighting – éclairage décoratif pour {societe}",
    emailBody:
      "Bonjour {contact},\n\nMerci pour notre échange. Pour vos projets d'aménagement, GLAM lighting propose :\n\n" +
      "– des suspensions, appliques et luminaires extérieurs pour les halls, salles, chambres et terrasses ;\n" +
      "– un tarif professionnel et une étude de projet, espace par espace ;\n" +
      "– l'installation par notre équipe et la livraison partout au Maroc (commandes de plus de 40 000 MAD) ;\n" +
      "– une garantie de 2 ans sur les luminaires et de 5 ans sur les ampoules.\n\n" +
      "Notre offre professionnelle : " +
      PROS +
      "\n\nNous pouvons vous recevoir au showroom, " +
      SHOWROOM +
      ", ou étudier vos espaces sur plans.\n\nBien cordialement," +
      SIGN,
  },
  promoteur: {
    label: "Promoteur immobilier",
    angle: "Résidences et villas haut de gamme : un luminaire signature valorise les parties communes et les biens témoins.",
    opener:
      "Bonjour, {commercial} de GLAM lighting, le showroom de luminaires d'Agdal à Rabat. Je souhaiterais parler à la personne en charge des finitions ou de l'aménagement de vos programmes, s'il vous plaît.",
    questions: [
      "Avez-vous des programmes en cours de finition ou des appartements témoins à aménager ?",
      "Qui choisit l'éclairage des parties communes : vous, l'architecte, le décorateur ?",
      "Livrez-vous les biens avec ou sans luminaires ?",
    ],
    pitch: [
      "Des pièces signatures pour les halls et les parties communes, et des gammes plus accessibles pour les volumes.",
      "Un tarif professionnel et une étude par programme.",
      "Installation par l'équipe GLAM, livraison partout au Maroc au-delà de 40 000 MAD.",
      "Fiches techniques de chaque pièce pour vos architectes et bureaux d'études.",
    ],
    objections: [
      [
        "« Ce n'est pas moi qui m'en occupe. »",
        "Pouvez-vous me donner le nom et l'e-mail de la bonne personne ? Je lui envoie notre présentation de votre part. (→ noter le nom, puis « Intéressé » avec e-mail)",
      ],
      ...COMMON_OBJECTIONS,
    ],
    close: "Je vous envoie notre présentation, et je vous propose une rencontre au showroom pour regarder un programme ensemble. Quel jour vous conviendrait ?",
    channel: "email",
    whatsapp:
      "Bonjour {contact}, c'est {commercial} de GLAM lighting, suite à notre appel.\n\nNotre offre pour les promoteurs (tarif pro, étude par programme, installation) : " +
      PROS +
      "\n\nShowroom : " +
      SHOWROOM,
    emailSubject: "GLAM lighting – luminaires pour vos programmes immobiliers",
    emailBody:
      "Bonjour {contact},\n\nMerci pour notre échange. Pour vos programmes, GLAM lighting propose :\n\n" +
      "– des pièces signatures pour les halls et parties communes, et des gammes plus accessibles pour les volumes ;\n" +
      "– un tarif professionnel et une étude par programme ;\n" +
      "– les fiches techniques de chaque pièce pour vos architectes et bureaux d'études ;\n" +
      "– l'installation par notre équipe et la livraison partout au Maroc (commandes de plus de 40 000 MAD).\n\n" +
      "Notre offre professionnelle : " +
      PROS +
      "\n\nJe serai ravi de vous recevoir au showroom, " +
      SHOWROOM +
      ", pour regarder un programme ensemble.\n\nBien cordialement," +
      SIGN,
  },
  entreprise: {
    label: "Entreprise",
    angle: "Bureaux, sièges, commerces : projets d'aménagement ou de rénovation.",
    opener:
      "Bonjour, {commercial} de GLAM lighting, le showroom de luminaires d'Agdal à Rabat. Je souhaiterais parler à la personne qui s'occupe de l'aménagement de vos locaux, s'il vous plaît.",
    questions: [
      "Avez-vous un aménagement, un déménagement ou une rénovation de vos locaux prévu ?",
      "Quels espaces sont concernés : accueil, bureaux, salles de réunion ?",
      "Travaillez-vous avec un architecte ou un décorateur ?",
    ],
    pitch: [
      "Des luminaires décoratifs pour l'accueil et les espaces de représentation.",
      "Un tarif professionnel, une étude de projet et l'installation par l'équipe GLAM.",
      "Garantie 2 ans sur les luminaires, 5 ans sur les ampoules.",
    ],
    objections: COMMON_OBJECTIONS,
    close: "Je vous envoie notre présentation et je vous propose une visite du showroom. Quel jour vous arrange ?",
    channel: "email",
    whatsapp:
      "Bonjour {contact}, c'est {commercial} de GLAM lighting, suite à notre appel.\n\nNotre offre pour les professionnels : " + PROS + "\n\nShowroom : " + SHOWROOM,
    emailSubject: "GLAM lighting – luminaires pour vos espaces",
    emailBody:
      "Bonjour {contact},\n\nMerci pour notre échange. GLAM lighting accompagne les entreprises dans l'éclairage décoratif de leurs espaces : tarif professionnel, étude de projet, installation par notre équipe, garantie de 2 ans sur les luminaires.\n\n" +
      "Notre offre professionnelle : " +
      PROS +
      "\n\nShowroom : " +
      SHOWROOM +
      ".\n\nBien cordialement," +
      SIGN,
  },
  autre: {
    label: "Autre professionnel",
    angle: "Contact professionnel à qualifier : comprendre son activité avant de présenter l'offre.",
    opener:
      "Bonjour {contact}, {commercial} de GLAM lighting, le showroom de luminaires d'Agdal à Rabat. Je vous appelle pour vous présenter notre offre aux professionnels. Vous avez deux minutes ?",
    questions: ["Quelle est votre activité exactement ?", "Avez-vous des projets d'aménagement en cours ou à venir ?"],
    pitch: [
      "Cinq maisons de luminaires présentées allumées au showroom.",
      "Un tarif professionnel, les fiches techniques, le sur mesure et l'étude de projet.",
    ],
    objections: COMMON_OBJECTIONS,
    close: "Je vous envoie notre présentation et je vous propose de passer au showroom. Quel jour vous arrange ?",
    channel: "whatsapp",
    whatsapp:
      "Bonjour {contact}, c'est {commercial} de GLAM lighting, suite à notre appel.\n\nNotre offre pour les professionnels : " + PROS + "\n\nShowroom : " + SHOWROOM,
    emailSubject: "GLAM lighting – notre offre pour les professionnels",
    emailBody:
      "Bonjour {contact},\n\nMerci pour notre échange. Voici notre offre pour les professionnels : " +
      PROS +
      "\n\nShowroom : " +
      SHOWROOM +
      ".\n\nBien cordialement," +
      SIGN,
  },
};

export function segmentOf(kind: string | null | undefined): Segment {
  return kind && kind in SCRIPTS ? (kind as Segment) : "autre";
}

export function fill(t: string, v: { contact?: string | null; societe?: string | null; commercial: string; tel?: string | null; email?: string | null }) {
  return t
    .replaceAll("{contact}", v.contact?.trim() || "Madame, Monsieur")
    .replaceAll("{societe}", v.societe?.trim() || "votre établissement")
    .replaceAll("{commercial}", v.commercial)
    .replaceAll("{tel}", v.tel?.trim() || "05 37 67 02 62")
    .replaceAll("{email}", v.email?.trim() || "contact@glamlighting.ma");
}

/* ---------- Revenue Recovery: professionals who already bought from GLAM ---------- */

/** Opening line for a dormant client: he knows GLAM, the call is a follow-up, not a cold call. */
export const RECOVERY = {
  angle:
    "Client professionnel qui a déjà acheté chez GLAM mais plus depuis au moins 12 mois. Il connaît la maison : l'objectif est de reprendre contact et de savoir s'il a un projet en cours.",
  opener:
    "Bonjour {contact}, {commercial} de GLAM lighting, le showroom de l'Agdal. Vous avez déjà travaillé avec nous et je vous appelle pour prendre de vos nouvelles : avez-vous en ce moment des projets où l'éclairage n'est pas encore choisi ?",
  questions: [
    "Les luminaires que vous avez pris chez nous vous ont-ils donné satisfaction ? Un souci à régler ?",
    "Sur quels projets travaillez-vous en ce moment, et à quelle étape en êtes-vous ?",
    "Qui choisit l'éclairage sur ces projets : vous, le client, un architecte ?",
  ],
  // Filed as a private person in the ERP: may be a household or a company, so the words fit both.
  anglePerson:
    "Ancien client qui a beaucoup acheté chez GLAM, mais plus rien depuis au moins 12 mois. L'ERP le classe en particulier, mais c'est parfois une société : écoutez, puis corrigez sa fiche. L'objectif est de reprendre contact, sans insister.",
  openerPerson:
    "Bonjour {contact}, {commercial} de GLAM lighting, le showroom de l'Agdal. Vous avez déjà acheté vos luminaires chez nous et je vous appelle pour savoir si tout va bien : est-ce que je vous dérange ?",
  questionsPerson: [
    "Vos luminaires vous donnent-ils toujours satisfaction ? Un souci à régler, une ampoule ou une pièce à remplacer ?",
    "Avez-vous un projet en ce moment : une pièce à refaire, une nouvelle maison, un bureau ou un local ?",
    "Était-ce pour vous ou pour une société ? À quel nom devons-nous garder votre fiche ?",
  ],
};

/** Follow-up messages of the sequence, sent by the rep after checking them (never automatically). */
export const FOLLOWUPS: Record<number, { whatsapp: string; emailSubject: string; emailBody: string }> = {
  2: {
    whatsapp:
      "Bonjour {contact}, c'est {commercial} de GLAM lighting. Avez-vous pu regarder la présentation que je vous ai envoyée ? Je reste disponible pour toute question. Notre espace professionnel : " + PROS,
    emailSubject: "Suite à notre échange, GLAM lighting",
    emailBody:
      "Bonjour {contact},\n\nAvez-vous pu regarder la présentation que je vous ai envoyée ? Je reste disponible pour toute question sur nos collections ou nos conditions professionnelles.\n\nNotre espace professionnel : " + PROS + "\n\nBien cordialement,\n{commercial}\nGLAM lighting\n{tel}",
  },
  7: {
    whatsapp:
      "Bonjour {contact}, {commercial} de GLAM lighting. Je reviens vers vous au sujet de votre projet : souhaitez-vous que je vous prépare une sélection de luminaires ou un devis ?",
    emailSubject: "Votre projet d'éclairage, GLAM lighting",
    emailBody:
      "Bonjour {contact},\n\nJe reviens vers vous au sujet de votre projet. Souhaitez-vous que je vous prépare une sélection de luminaires ou un devis ? Il me suffit de quelques informations sur les espaces à éclairer.\n\nBien cordialement,\n{commercial}\nGLAM lighting\n{tel}",
  },
  15: {
    whatsapp:
      "Bonjour {contact}, {commercial} de GLAM lighting. Si votre projet avance, je peux vous recevoir au showroom de l'Agdal (20, rue du 16 Novembre), du lundi au samedi de 9h30 à 19h, pour voir les pièces en vrai. Quel jour vous arrangerait ?",
    emailSubject: "Une visite au showroom de l'Agdal ?",
    emailBody:
      "Bonjour {contact},\n\nSi votre projet avance, je serais ravi(e) de vous recevoir au showroom de l'Agdal, 20, rue du 16 Novembre, du lundi au samedi de 9h30 à 19h, pour voir les pièces en vrai. Quel jour vous arrangerait ?\n\nBien cordialement,\n{commercial}\nGLAM lighting\n{tel}",
  },
  30: {
    whatsapp:
      "Bonjour {contact}, {commercial} de GLAM lighting. Je ne veux pas vous déranger davantage : je vous laisse mon numéro ({tel}) pour le jour où vous aurez un projet d'éclairage. Au plaisir de vous recevoir.",
    emailSubject: "Je reste à votre disposition, GLAM lighting",
    emailBody:
      "Bonjour {contact},\n\nJe ne veux pas vous déranger davantage. Je reste à votre disposition le jour où vous aurez un projet d'éclairage : vous pouvez me joindre au {tel}.\n\nAu plaisir de vous recevoir,\n{commercial}\nGLAM lighting",
  },
};

/* ---------- Strategic and sensitive clients (State, embassies, institutions), activated by an administrator ---------- */

/** Formal tone, no pressure, no name-dropping: the aim is to find the right department and send a written presentation. */
export const STRATEGIC: Script = {
  label: "Client stratégique",
  angle:
    "Institution ou client sensible, activé par la direction. Lisez les consignes avant d'appeler. Restez formel, n'insistez jamais, et ne citez aucun autre client.",
  opener:
    "Bonjour, {commercial}, de la société GLAM lighting à Rabat. Pourriez-vous me mettre en relation avec le service chargé des achats ou de l'aménagement de vos locaux, s'il vous plaît ?",
  questions: [
    "Quel service s'occupe de l'éclairage et de l'aménagement de vos espaces de réception ?",
    "Sous quelle forme souhaitez-vous recevoir notre présentation : e-mail, courrier ou dépôt sur place ?",
    "Comment se passe une consultation chez vous : demande de devis, bon de commande ou appel d'offres ?",
  ],
  pitch: [
    "Des luminaires décoratifs pour les espaces de réception et de représentation.",
    "Une étude du projet, l'installation par l'équipe GLAM et des fiches techniques pour vos dossiers.",
    "Garantie 2 ans sur les luminaires, 5 ans sur les ampoules.",
  ],
  objections: [
    ["« Envoyez-nous un courrier. »", "Bien sûr. À quel service et à quel nom dois-je l'adresser ? Puis arrêtez-vous là et notez la réponse."],
    ["« Nous passons par appel d'offres. »", "Je comprends. Où publiez-vous vos consultations, et peut-on se faire référencer comme fournisseur ?"],
    ["« Qui vous a donné ce contact ? »", "Ne donnez aucun nom. « Je vous appelle au nom de GLAM lighting. Si vous préférez, la direction peut vous écrire directement. »"],
    ["Toute autre question sensible", "« Je transmets à la direction, qui reviendra vers vous. » Notez la question et prévenez le gérant."],
  ],
  close: "Je vous remercie. Je vous adresse notre présentation par écrit, et la direction de GLAM lighting reste à votre disposition.",
  channel: "email",
  whatsapp: "Bonjour, {commercial} de GLAM lighting. Comme convenu, voici notre présentation : " + PROS + "\n\nLa direction reste à votre disposition.",
  emailSubject: "Présentation de GLAM lighting, Rabat",
  emailBody:
    "Madame, Monsieur,\n\nComme convenu, je vous adresse la présentation de GLAM lighting, showroom de luminaires décoratifs à Rabat. Nous accompagnons les projets d'éclairage des espaces de réception et de représentation : étude, fiches techniques, installation par notre équipe et garantie de 2 ans sur les luminaires.\n\n" +
    "Présentation : " +
    PROS +
    "\n\nNous répondons à vos demandes de devis et à vos consultations selon vos procédures. La direction de GLAM lighting reste à votre disposition.\n\nVeuillez agréer, Madame, Monsieur, l'expression de nos salutations distinguées." +
    SIGN,
};
