/** Client score, database side. A company and the people attached to it are one client. */
import { all, first } from "../pro/db.server";
import { DEFAULT_RULES, rulesError, scoreOf, type Score, type ScoreRules } from "./score";

const KEY = "score_regles";

export async function scoreRules(): Promise<ScoreRules> {
  const row = await first<{ value: string }>("SELECT value FROM settings WHERE key = ?", KEY);
  if (!row?.value) return DEFAULT_RULES;
  try {
    const r = JSON.parse(row.value) as ScoreRules;
    return rulesError(r) ? DEFAULT_RULES : r;
  } catch {
    return DEFAULT_RULES;
  }
}

export { KEY as RULES_KEY };

interface Raw {
  g: number;
  id: number;
  name: string;
  kinds: string;
  total: number;
  visits: number;
  last_at: string;
  phone: string | null;
  city: string | null;
  owner_id: number | null;
  owner: string | null;
  queue_owner: string | null;
  strategic: number;
  internal: number;
}

/** Every client with purchases, or one of them. The caller leaves out strategic and internal clients. */
async function raw(only?: number) {
  const pick = only ? "AND (c.id = ? OR c.company_contact_id = ?)" : "";
  const g = "COALESCE(c.company_contact_id, c.id)";
  const nameOf = (a: string) => `COALESCE(NULLIF(TRIM(COALESCE(${a}.first_name,'') || ' ' || COALESCE(${a}.last_name,'')), ''), ${a}.company)`;
  return all<Raw>(
    `WITH buys AS MATERIALIZED (
       SELECT ${g} AS g, SUM(s.total_ttc) AS total, COUNT(DISTINCT substr(s.sold_at, 1, 10)) AS visits, MAX(s.sold_at) AS last_at
       FROM sales s JOIN contacts c ON c.id = s.contact_id
       WHERE s.status NOT IN ('annulee','transfert') AND s.total_ttc > 0 AND c.merged_into IS NULL ${pick} GROUP BY 1
     ), who AS MATERIALIZED (
       SELECT ${g} AS g, group_concat(DISTINCT c.kind) AS kinds, MAX(c.strategic) AS strategic, MAX(c.internal) AS internal, MAX(COALESCE(c.phone, c.mobile)) AS phone,
         MAX(c.city) AS city, COALESCE(MIN(CASE WHEN c.company_contact_id IS NOT NULL THEN c.id END), c.id) AS id, MAX(c.owner_id) AS owner_id
       FROM contacts c WHERE c.merged_into IS NULL ${pick} GROUP BY 1
     ), queue AS MATERIALIZED (
       SELECT ${g} AS g, MIN(p.owner_id) AS owner_id FROM prospects p JOIN contacts c ON c.id = p.contact_id WHERE p.do_not_contact = 0 ${pick} GROUP BY 1
     )
     SELECT who.*, buys.total, buys.visits, buys.last_at,
       CASE WHEN who.id != who.g THEN ${nameOf("r")} || ' · ' || COALESCE(${nameOf("co")}, '') ELSE COALESCE(${nameOf("r")}, 'Contact #' || r.id) END AS name,
       u.first_name || ' ' || u.last_name AS owner, q.first_name || ' ' || q.last_name AS queue_owner
     FROM buys JOIN who ON who.g = buys.g JOIN contacts r ON r.id = who.id JOIN contacts co ON co.id = who.g
       LEFT JOIN users u ON u.id = who.owner_id LEFT JOIN queue ON queue.g = who.g LEFT JOIN users q ON q.id = queue.owner_id`,
    ...(only ? [only, only, only, only, only, only] : []),
  );
}

export interface ScoredClient extends Score {
  id: number;
  name: string;
  total: number;
  visits: number;
  last_at: string;
  phone: string | null;
  city: string | null;
  owner: string | null;
  queue_owner: string | null;
}

const today = () => new Date().toISOString().slice(0, 10);

function scored(r: Raw, rules: ScoreRules): ScoredClient {
  const s = scoreOf({ kinds: (r.kinds ?? "").split(","), lastAt: r.last_at, name: r.name, phone: r.phone, total: r.total, visits: r.visits }, today(), rules);
  return { ...s, city: r.city, id: r.id, last_at: r.last_at, name: r.name, owner: r.owner, phone: r.phone, queue_owner: r.queue_owner, total: r.total, visits: r.visits };
}

/** Best first. Strategic clients, clients of the house and contacts without purchases have no score. */
export async function allScores() {
  const [rows, rules] = await Promise.all([raw(), scoreRules()]);
  return { clients: rows.filter((r) => !r.strategic && !r.internal).map((r) => scored(r, rules)).sort((a, b) => b.score - a.score || b.total - a.total), rules };
}

/** Score of the client this record belongs to, or null when it has none. */
export async function clientScore(id: number): Promise<ScoredClient | null> {
  const c = await first<{ g: number }>("SELECT COALESCE(company_contact_id, id) AS g FROM contacts WHERE id = ? AND merged_into IS NULL", id);
  if (!c) return null;
  const [rows, rules] = await Promise.all([raw(c.g), scoreRules()]);
  const flags = await first<{ x: number }>("SELECT MAX(MAX(strategic, internal, direction_only)) AS x FROM contacts WHERE merged_into IS NULL AND (id = ? OR company_contact_id = ?)", c.g, c.g);
  return rows[0] && !flags?.x ? scored(rows[0], rules) : null;
}
