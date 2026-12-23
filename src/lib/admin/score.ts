/** Client score out of 100: rules and calculation, shared by server and browser. No database here. */

/** [from this value on, points], highest first. */
export type Steps = [number, number][];

export interface ScoreRules {
  /** Purchases TTC since the beginning. */
  amount: Steps;
  /** Different days with a purchase. */
  visits: Steps;
  /** Months since the last purchase: [up to this many months, points], shortest first. */
  recency: Steps;
  /** Points when the last purchase is older than every step. */
  recencyElse: number;
  kind: { prescripteur: number; societe: number; particulier: number };
  phone: number;
  levels: { A: number; B: number; C: number };
}

/** Rules approved on 23/12/2026. */
export const DEFAULT_RULES: ScoreRules = {
  amount: [[100000, 35], [50000, 28], [20000, 21], [10000, 14], [3000, 7], [0, 3]],
  kind: { particulier: 5, prescripteur: 20, societe: 14 },
  levels: { A: 65, B: 45, C: 30 },
  phone: 5,
  recency: [[6, 20], [12, 16], [24, 11], [36, 6]],
  recencyElse: 2,
  visits: [[10, 20], [5, 15], [3, 10], [2, 6], [1, 2]],
};

export type Level = "A" | "B" | "C" | "D";

export const LEVEL_ACTION: Record<Level, string> = {
  A: "Suivi personnel",
  B: "À appeler en priorité",
  C: "Relance WhatsApp, à la main",
  D: "Pas d'appel, sauf s'il revient",
};

export interface ScoreInput {
  name: string;
  /** Kinds of every record of the client. */
  kinds: string[];
  total: number;
  visits: number;
  lastAt: string;
  phone: string | null;
}

export interface ScorePart {
  label: string;
  max: number;
  points: number;
  why: string;
}

export interface Score {
  level: Level;
  parts: ScorePart[];
  score: number;
}

const PRESCRIPTEURS = ["architecte", "decorateur", "promoteur", "hotel"];
/** The old software filed many companies as private persons: their name gives them away. */
const COMPANY_NAME =
  /\b(ste|sarl|sa|societe|hotels?|design|groupe?|company|restaurant|immobiliere?|invest|services?|cabinet|clinique|construction|travaux|deco|archi\w*|electr\w*|trading|consulting|maroc bureau)\b/;

export function plain(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function clientType(kinds: string[], name: string): "prescripteur" | "societe" | "particulier" {
  if (kinds.some((k) => PRESCRIPTEURS.includes(k))) return "prescripteur";
  if (kinds.includes("entreprise") || COMPANY_NAME.test(plain(name))) return "societe";
  return "particulier";
}

/** Months between two dates, on an average month. */
export function monthsSince(from: string, today: string) {
  return Math.max(0, (Date.parse(`${today.slice(0, 10)}T12:00:00Z`) - Date.parse(`${from.slice(0, 10)}T12:00:00Z`)) / 864e5 / 30.4375);
}

const atLeast = (v: number, steps: Steps) => steps.find(([min]) => v >= min)?.[1] ?? 0;
const top = (steps: Steps, other = 0) => Math.max(other, ...steps.map((s) => s[1]));
const dh = (n: number) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} MAD`;
const fr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function scoreOf(c: ScoreInput, today: string, rules: ScoreRules = DEFAULT_RULES): Score {
  const type = clientType(c.kinds, c.name);
  const months = monthsSince(c.lastAt, today);
  const known = c.kinds.some((k) => k !== "particulier" && k !== "autre");
  const parts: ScorePart[] = [
    { label: "Montant acheté", max: top(rules.amount), points: atLeast(c.total, rules.amount), why: `${dh(c.total)} TTC depuis 2020` },
    { label: "Fidélité", max: top(rules.visits), points: atLeast(c.visits, rules.visits), why: `${c.visits} visite${c.visits > 1 ? "s" : ""} avec achat` },
    { label: "Dernier achat", max: top(rules.recency, rules.recencyElse), points: rules.recency.find(([max]) => months <= max)?.[1] ?? rules.recencyElse, why: `le ${fr(c.lastAt)}` },
    {
      label: "Type de client",
      max: Math.max(rules.kind.prescripteur, rules.kind.societe, rules.kind.particulier),
      points: rules.kind[type],
      why: type === "prescripteur" ? "Architecte, décorateur, promoteur ou hôtel" : type === "societe" ? (known ? "Société" : "Société, d'après son nom : corrigez le type sur sa fiche") : "Particulier",
    },
    { label: "Joignable", max: rules.phone, points: c.phone ? rules.phone : 0, why: c.phone ? "Téléphone connu" : "Pas de téléphone" },
  ];
  const score = parts.reduce((s, p) => s + p.points, 0);
  return { level: levelOf(score, rules), parts, score };
}

export function levelOf(score: number, rules: ScoreRules = DEFAULT_RULES): Level {
  return score >= rules.levels.A ? "A" : score >= rules.levels.B ? "B" : score >= rules.levels.C ? "C" : "D";
}

/** What is wrong with a set of rules, in words the manager understands; null when they are usable. */
export function rulesError(r: ScoreRules): string | null {
  const max = top(r.amount) + top(r.visits) + top(r.recency, r.recencyElse) + Math.max(r.kind.prescripteur, r.kind.societe, r.kind.particulier) + r.phone;
  if (max !== 100) return `Le total des points maximum doit faire 100 : il fait ${max}.`;
  if (!(r.levels.A > r.levels.B && r.levels.B > r.levels.C && r.levels.C > 0)) return "Les niveaux doivent descendre : A plus haut que B, B plus haut que C.";
  const down = (s: Steps) => s.every((x, i) => !i || (x[0] < s[i - 1][0] && x[1] <= s[i - 1][1]));
  if (!down(r.amount)) return "Montant acheté : les paliers et leurs points doivent descendre.";
  if (!down(r.visits)) return "Fidélité : les paliers et leurs points doivent descendre.";
  if (!r.recency.every((x, i) => !i || (x[0] > r.recency[i - 1][0] && x[1] <= r.recency[i - 1][1])) || r.recencyElse > r.recency[r.recency.length - 1][1])
    return "Dernier achat : plus l'achat est ancien, moins il doit donner de points.";
  return null;
}
