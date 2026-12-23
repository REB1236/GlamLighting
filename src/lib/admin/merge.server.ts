/**
 * Duplicate contacts: detection and reversible merge.
 * A merge never deletes a contact: the duplicate keeps its row, gets merged_into = master and disappears from the lists.
 * Its sales, notes, site requests and prospecting move to the master; every move is logged in contact_merges for undo.
 */
import { all, batch, first, ProError } from "../pro/db.server";

type Bind = string | number | null;
type Stmt = { sql: string; args: Bind[] };

export interface DupContact {
  id: number;
  kind: string;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  city: string | null;
  status: string;
  ext_id: string | null;
  created_at: string;
  has_ice: number;
  company_contact_id: number | null;
  sales_n: number;
  sales_total: number | null;
  last_sale: string | null;
}

/** 0612345678 form; empty when not a number. */
export function normPhone(p: string | null | undefined) {
  let d = (p ?? "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00212")) d = `0${d.slice(5)}`;
  else if (d.startsWith("212")) d = `0${d.slice(3)}`;
  else if (d.length === 9 && /^[5-8]/.test(d)) d = `0${d}`;
  return d;
}

/** Placeholder e-mails of the old system (@monluminaire and its misspellings) are not real addresses. */
export function realEmail(e: string | null | undefined) {
  return e && !/@.*monlum/i.test(e) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()) ? e.trim().toLowerCase() : "";
}

/** Name words, accents and order ignored: "El Alami Karim" = "karim el-alami". */
export function nameKey(c: { first_name: string | null; last_name: string | null; company: string | null }) {
  return [c.first_name, c.last_name, c.company]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .sort()
    .join(" ");
}

/** Above this many contacts, a number is a placeholder (06 00 00 00 00…) and proves nothing. */
const MAX_SHARED = 20;

async function loadContacts() {
  return all<DupContact>(
    `SELECT c.id, c.kind, c.first_name, c.last_name, c.company, c.email, c.phone, c.mobile, c.city, c.status, c.ext_id, c.created_at,
       (c.ice IS NOT NULL AND TRIM(c.ice) != '') AS has_ice, c.company_contact_id,
       COALESCE(s.n, 0) AS sales_n, s.total AS sales_total, s.last_at AS last_sale
     FROM contacts c LEFT JOIN (
       SELECT contact_id, COUNT(*) AS n, SUM(total_ttc) AS total, MAX(sold_at) AS last_at FROM sales
       WHERE contact_id IS NOT NULL AND status NOT IN ('annulee','transfert') GROUP BY contact_id
     ) s ON s.contact_id = c.id
     WHERE c.merged_into IS NULL`,
  );
}

function phonesOf(c: DupContact) {
  return [...new Set([normPhone(c.phone), normPhone(c.mobile)])].filter((p) => /^0[5-8]\d{8}$/.test(p));
}

/** Pairs a person said are different people. */
async function notSame() {
  const rows = await all<{ a: number; b: number }>("SELECT a, b FROM contact_not_dup");
  return new Set(rows.map((r) => `${Math.min(r.a, r.b)}-${Math.max(r.a, r.b)}`));
}

export interface DupGroup {
  key: string;
  reason: string;
  contacts: DupContact[];
}

/** A record that stands for a company: marked "entreprise" or carrying an ICE. */
export function isCompany(c: { kind: string; has_ice: number }) {
  return c.kind === "entreprise" || Boolean(c.has_ice);
}

/** Best record of a group: most purchases, then client, then most complete, then the oldest. */
export function pickMaster(group: DupContact[]) {
  const score = (c: DupContact) =>
    [c.email && realEmail(c.email), c.phone, c.mobile, c.company, c.city, c.first_name, c.last_name].filter(Boolean).length;
  return [...group].sort(
    (a, b) =>
      b.sales_n - a.sales_n ||
      (b.status === "client" ? 1 : 0) - (a.status === "client" ? 1 : 0) ||
      score(b) - score(a) ||
      a.id - b.id,
  )[0];
}

/**
 * Sure duplicates: same number and same name, or same real e-mail and same name.
 * Possible duplicates: same number or same real e-mail, different names — for a person to decide.
 */
export async function findDuplicates() {
  const rows = await loadContacts();
  const no = await notSame();
  const freq = new Map<string, number>();
  for (const c of rows) for (const p of phonesOf(c)) freq.set(p, (freq.get(p) ?? 0) + 1);
  const usable = (p: string) => (freq.get(p) ?? 0) <= MAX_SHARED;

  // Union-find over the sure keys.
  const idx = new Map(rows.map((c, i) => [c.id, i]));
  const parent = rows.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const keyed = new Map<string, number[]>();
  rows.forEach((c, i) => {
    const nm = nameKey(c);
    if (!nm) return;
    const keys = new Set([...phonesOf(c).filter(usable).map((p) => `t:${p}|${nm}`), ...(realEmail(c.email) ? [`e:${realEmail(c.email)}|${nm}`] : [])]);
    for (const k of keys) {
      if (!keyed.has(k)) keyed.set(k, []);
      keyed.get(k)!.push(i);
    }
  });
  for (const list of keyed.values())
    for (let k = 1; k < list.length; k++) {
      const a = rows[list[0]].id;
      const b = rows[list[k]].id;
      if (no.has(`${Math.min(a, b)}-${Math.max(a, b)}`)) continue;
      const ra = find(list[0]);
      const rb = find(list[k]);
      if (ra !== rb) parent[rb] = ra;
    }
  const comps = new Map<number, DupContact[]>();
  rows.forEach((c, i) => {
    const r = find(i);
    if (!comps.has(r)) comps.set(r, []);
    comps.get(r)!.push(c);
  });
  const sure: DupGroup[] = [...comps.values()]
    .filter((g) => g.length > 1)
    .map((g) => ({ contacts: g, key: `s:${Math.min(...g.map((c) => c.id))}`, reason: "Même nom et même téléphone ou e-mail" }));

  // Possible: contacts sharing a number or an e-mail who are not already in the same sure group.
  const rootOf = (id: number) => find(idx.get(id)!);
  const shared = new Map<string, DupContact[]>();
  for (const c of rows) {
    const keys = new Set([...phonesOf(c).filter(usable).map((p) => `t:${p}`), ...(realEmail(c.email) ? [`e:${realEmail(c.email)}`] : [])]);
    for (const k of keys) {
      if (!shared.has(k)) shared.set(k, []);
      shared.get(k)!.push(c);
    }
  }
  const dismissed = new Set((await all<{ key: string }>("SELECT key FROM contact_dup_dismissed")).map((r) => r.key));
  const possible: DupGroup[] = [];
  for (const [k, g] of shared) {
    if (g.length < 2 || new Set(g.map((c) => rootOf(c.id))).size < 2) continue;
    // A person already attached to the company of the group: nothing left to decide.
    const companies = new Set(g.filter(isCompany).map((c) => c.id));
    if (companies.size && g.every((c) => companies.has(c.id) || (c.company_contact_id !== null && companies.has(c.company_contact_id)))) continue;
    const ids = g.map((c) => c.id).sort((a, b) => a - b);
    const key = `${k}#${ids.join(",")}`;
    if (dismissed.has(key)) continue;
    possible.push({ contacts: g, key, reason: k.startsWith("t:") ? "Même numéro, noms différents" : "Même e-mail, noms différents" });
  }
  // Biggest clients first: those are the ones that matter for the sales history.
  const value = (g: DupGroup) => g.contacts.reduce((s, c) => s + (c.sales_total ?? 0), 0);
  sure.sort((a, b) => value(b) - value(a));
  possible.sort((a, b) => value(b) - value(a));
  return { possible, sure, total: rows.length };
}

const FILL = ["email", "phone", "mobile", "company", "city", "first_name", "last_name", "ice", "source", "owner_id", "showroom"] as const;

/**
 * Merges the duplicates into the master, in one transaction.
 * Returns the statements so several groups can be merged in one batch.
 */
export async function mergeStatements(masterId: number, dupIds: number[], rule: string, userId: number): Promise<Stmt[]> {
  const ids = [masterId, ...dupIds];
  if (new Set(ids).size !== ids.length || !dupIds.length) throw new ProError("Fusion invalide.");
  const marks = ids.map(() => "?").join(",");
  const people = await all<Record<string, Bind> & { id: number; merged_into: number | null }>(
    `SELECT id, kind, first_name, last_name, company, email, phone, mobile, city, ice, source, owner_id, showroom, status, notes, direction_only, strategic, merged_into FROM contacts WHERE id IN (${marks})`,
    ...ids,
  );
  if (people.length !== ids.length || people.some((p) => p.merged_into)) throw new ProError("Un des contacts n'existe plus ou est déjà fusionné.");
  const master = people.find((p) => p.id === masterId)!;
  const dups = dupIds.map((id) => people.find((p) => p.id === id)!);
  const dm = dupIds.map(() => "?").join(",");

  // What moves, recorded before moving so the merge can be undone.
  const [sales, notes, inquiries, calls, prospects] = await Promise.all([
    all<{ id: number; contact_id: number }>(`SELECT id, contact_id FROM sales WHERE contact_id IN (${dm})`, ...dupIds),
    all<{ id: number; contact_id: number }>(`SELECT id, contact_id FROM contact_notes WHERE contact_id IN (${dm})`, ...dupIds),
    all<{ id: number; contact_id: number }>(`SELECT id, contact_id FROM inquiries WHERE contact_id IN (${dm})`, ...dupIds),
    all<{ id: number; contact_id: number }>(`SELECT id, contact_id FROM prospect_calls WHERE contact_id IN (${dm})`, ...dupIds),
    all<Record<string, Bind> & { contact_id: number }>(`SELECT * FROM prospects WHERE contact_id IN (${marks})`, ...ids),
  ]);

  // Master's empty fields are filled from the duplicates; other numbers go to the notes.
  const patch: Record<string, Bind> = {};
  for (const f of FILL) {
    const cur = master[f];
    const empty = cur === null || cur === "" || (f === "email" && !realEmail(String(cur ?? "")));
    if (!empty) continue;
    const from = dups.find((d) => d[f] !== null && d[f] !== "" && (f !== "email" || realEmail(String(d[f]))));
    if (from) patch[f] = from[f];
  }
  if ((master.kind === "particulier" || master.kind === "autre") && dups.some((d) => d.kind !== "particulier" && d.kind !== "autre"))
    patch.kind = dups.find((d) => d.kind !== "particulier" && d.kind !== "autre")!.kind;
  if (!master.direction_only && dups.some((d) => d.direction_only)) patch.direction_only = 1;
  if (!master.strategic && dups.some((d) => d.strategic)) patch.strategic = 1;
  if (master.status !== "client" && dups.some((d) => d.status === "client")) patch.status = "client";
  const known = new Set([normPhone(String(master.phone ?? "")), normPhone(String(master.mobile ?? "")), normPhone(String(patch.phone ?? "")), normPhone(String(patch.mobile ?? ""))]);
  const extra: string[] = [];
  for (const d of dups)
    for (const p of [d.phone, d.mobile]) {
      const n = normPhone(String(p ?? ""));
      if (n && !known.has(n)) {
        known.add(n);
        extra.push(String(p));
      }
    }
  const knownMail = new Set([realEmail(String(master.email ?? "")), realEmail(String(patch.email ?? ""))]);
  for (const d of dups) {
    const e = realEmail(String(d.email ?? ""));
    if (e && !knownMail.has(e)) {
      knownMail.add(e);
      extra.push(e);
    }
  }
  const dupNotes = dups.map((d) => d.notes).filter(Boolean) as string[];
  const addNote = [...(extra.length ? [`Autres coordonnées (fusion) : ${extra.join(", ")}`] : []), ...dupNotes].join("\n");
  if (addNote) patch.notes = [master.notes, addNote].filter(Boolean).join("\n");

  // Prospecting: the master keeps its own; else the most advanced duplicate's queue entry moves to it.
  const masterProspect = prospects.find((p) => p.contact_id === masterId) ?? null;
  const dupProspects = prospects.filter((p) => p.contact_id !== masterId);
  const movedProspect = !masterProspect && dupProspects.length ? dupProspects[0] : null;
  const droppedProspects = dupProspects.filter((p) => p !== movedProspect);

  const before = Object.fromEntries(Object.keys(patch).map((k) => [k, master[k] ?? null]));
  const log = {
    calls: calls.map((r) => [r.id, r.contact_id]),
    droppedProspects,
    inquiries: inquiries.map((r) => [r.id, r.contact_id]),
    movedProspect: movedProspect ? movedProspect.contact_id : null,
    notes: notes.map((r) => [r.id, r.contact_id]),
    sales: sales.map((r) => [r.id, r.contact_id]),
  };

  const stmts: Stmt[] = [
    {
      args: [masterId, JSON.stringify(dupIds), rule, JSON.stringify(before), JSON.stringify(log), userId],
      sql: "INSERT INTO contact_merges (master_id, dup_ids, rule, master_before, moved, user_id) VALUES (?, ?, ?, ?, ?, ?)",
    },
    { args: [masterId, ...dupIds], sql: `UPDATE sales SET contact_id = ? WHERE contact_id IN (${dm})` },
    { args: [masterId, ...dupIds], sql: `UPDATE contact_notes SET contact_id = ? WHERE contact_id IN (${dm})` },
    { args: [masterId, ...dupIds], sql: `UPDATE inquiries SET contact_id = ? WHERE contact_id IN (${dm})` },
    { args: [masterId, ...dupIds], sql: `UPDATE prospect_calls SET contact_id = ? WHERE contact_id IN (${dm})` },
  ];
  for (const p of droppedProspects) stmts.push({ args: [p.contact_id], sql: "DELETE FROM prospects WHERE contact_id = ?" });
  if (movedProspect) stmts.push({ args: [masterId, movedProspect.contact_id], sql: "UPDATE prospects SET contact_id = ? WHERE contact_id = ?" });
  const cols = Object.keys(patch);
  if (cols.length)
    stmts.push({
      args: [...cols.map((c) => patch[c]), masterId],
      sql: `UPDATE contacts SET ${cols.map((c) => `${c} = ?`).join(", ")}, updated_at = datetime('now') WHERE id = ?`,
    });
  // People attached to a merged company follow it to the master.
  stmts.push({ args: [masterId, ...dupIds], sql: `UPDATE contacts SET company_contact_id = ? WHERE company_contact_id IN (${dm})` });
  stmts.push({ args: [masterId, ...dupIds], sql: `UPDATE contacts SET merged_into = ?, updated_at = datetime('now') WHERE id IN (${dm})` });
  return stmts;
}

export async function merge(masterId: number, dupIds: number[], rule: string, userId: number) {
  await batch(await mergeStatements(masterId, dupIds, rule, userId));
}

/** Undoes one merge: the duplicates come back with everything that was theirs, the master gets its fields back. */
export async function undoMerge(mergeId: number, userId: number) {
  const m = await first<{ id: number; master_id: number; dup_ids: string; master_before: string; moved: string; undone_at: string | null }>(
    "SELECT id, master_id, dup_ids, master_before, moved, undone_at FROM contact_merges WHERE id = ?",
    mergeId,
  );
  if (!m) throw new ProError("Fusion introuvable.", "notfound");
  if (m.undone_at) throw new ProError("Cette fusion a déjà été annulée.");
  const later = await first<{ id: number }>("SELECT id FROM contact_merges WHERE master_id = ? AND id > ? AND undone_at IS NULL", m.master_id, m.id);
  if (later) throw new ProError("Une fusion plus récente touche cette fiche : annulez-la d'abord.");
  const dupIds = JSON.parse(m.dup_ids) as number[];
  const before = JSON.parse(m.master_before) as Record<string, Bind>;
  const moved = JSON.parse(m.moved) as {
    sales: [number, number][];
    notes: [number, number][];
    inquiries: [number, number][];
    calls: [number, number][];
    movedProspect: number | null;
    droppedProspects: Record<string, Bind>[];
  };
  const back = (table: string, list: [number, number][]) =>
    list.map(([id, cid]) => ({ args: [cid, id, m.master_id] as Bind[], sql: `UPDATE ${table} SET contact_id = ? WHERE id = ? AND contact_id = ?` }));
  const stmts: Stmt[] = [
    ...back("sales", moved.sales),
    ...back("contact_notes", moved.notes),
    ...back("inquiries", moved.inquiries),
    ...back("prospect_calls", moved.calls),
  ];
  // Sales imported from the ERP after the merge follow their ERP client back to the restored record.
  for (const d of dupIds)
    stmts.push({
      args: [d, m.master_id, d],
      sql: "UPDATE sales SET contact_id = ? WHERE contact_id = ? AND client_ext IS NOT NULL AND client_ext = (SELECT ext_id FROM contacts WHERE id = ?)",
    });
  if (moved.movedProspect) stmts.push({ args: [moved.movedProspect, m.master_id], sql: "UPDATE prospects SET contact_id = ? WHERE contact_id = ?" });
  for (const p of moved.droppedProspects) {
    const cols = Object.keys(p);
    stmts.push({ args: cols.map((c) => p[c]), sql: `INSERT OR IGNORE INTO prospects (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})` });
  }
  const cols = Object.keys(before);
  if (cols.length)
    stmts.push({ args: [...cols.map((c) => before[c]), m.master_id], sql: `UPDATE contacts SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?` });
  stmts.push({ args: [m.master_id, ...dupIds], sql: `UPDATE contacts SET merged_into = NULL WHERE merged_into = ? AND id IN (${dupIds.map(() => "?").join(",")})` });
  stmts.push({ args: [userId, m.id], sql: "UPDATE contact_merges SET undone_at = datetime('now'), undone_by = ? WHERE id = ?" });
  await batch(stmts);
  return { restored: dupIds.length };
}
