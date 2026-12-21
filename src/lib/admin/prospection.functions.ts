import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, batch, clean, first, ProError, run } from "../pro/db.server";
import { mailReady, sendMail } from "../site/mail.server";
import { CONTACT_KINDS, keysOf } from "./options";
import { CALL_OUTCOMES, CHANNELS, MAX_ATTEMPTS, OPEN_STAGES, PROSPECT_STAGES } from "./prospection-options";
import { fill, SCRIPTS, segmentOf } from "./prospection-scripts";

const id = z.number().int().positive();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const OPEN = OPEN_STAGES.map((s) => `'${s}'`).join(",");

/* ---------- helpers ---------- */

/** Moroccan number in a comparable form: 0XXXXXXXXX. */
export function normPhone(p: string | null | undefined) {
  const d = (p ?? "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00212")) return `0${d.slice(5)}`;
  if (d.startsWith("212")) return `0${d.slice(3)}`;
  if (d.length === 9 && /^[5-8]/.test(d)) return `0${d}`;
  return d;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/** Date in n working days (Sunday skipped: the showroom is closed). */
function workingDays(n: number) {
  const d = new Date();
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 0) left--;
  }
  return d.toISOString().slice(0, 10);
}

function isManager(role: string) {
  return role === "admin";
}

async function team() {
  return all<{ id: number; name: string; role: string }>(
    "SELECT id, first_name || ' ' || last_name AS name, role FROM users WHERE role IN ('admin','vendeur') AND status = 'active' ORDER BY first_name",
  );
}

export interface QueueItem {
  contact_id: number;
  kind: string;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  stage: string;
  priority: number;
  next_call_at: string | null;
  attempts: number;
  last_outcome: string | null;
  last_call_at: string | null;
  why: string | null;
  owner_id: number | null;
}

const QUEUE_SELECT = `SELECT p.contact_id, c.kind, c.first_name, c.last_name, c.company, c.phone, c.email, c.city,
  p.stage, p.priority, p.next_call_at, p.attempts, p.last_outcome, p.last_call_at, p.why, p.owner_id
  FROM prospects p JOIN contacts c ON c.id = p.contact_id`;

/* ---------- the rep's day ---------- */

export const prospectionQueueFn = createServerFn({ method: "GET" })
  .validator(z.object({ owner: z.number().int().positive().optional() }))
  .handler(async ({ data }) => {
    const me = await requireStaff("crm");
    const manager = isManager(me.role);
    const owner = manager && data.owner ? data.owner : me.id;
    const today = todayIso();
    const [due, fresh, rdv, callsToday, open, people] = await Promise.all([
      // Promised callbacks and follow-ups that are due (late first).
      all<QueueItem>(
        `${QUEUE_SELECT} WHERE p.owner_id = ? AND p.do_not_contact = 0 AND p.stage IN ('a_rappeler','interesse','devis')
         AND p.next_call_at IS NOT NULL AND p.next_call_at <= ? ORDER BY p.next_call_at, p.priority`,
        owner,
        today,
      ),
      // New prospects and unanswered ones whose retry date has come.
      all<QueueItem>(
        `${QUEUE_SELECT} WHERE p.owner_id = ? AND p.do_not_contact = 0 AND p.stage = 'a_appeler'
         AND (p.next_call_at IS NULL OR p.next_call_at <= ?) ORDER BY p.priority, p.attempts, p.created_at LIMIT 40`,
        owner,
        today,
      ),
      all<QueueItem>(
        `${QUEUE_SELECT} WHERE p.owner_id = ? AND p.stage = 'rdv' AND p.next_call_at >= ? ORDER BY p.next_call_at LIMIT 20`,
        owner,
        today,
      ),
      first<{ n: number; ok: number }>(
        `SELECT COUNT(*) AS n, SUM(CASE WHEN outcome IN ('interesse','rdv') THEN 1 ELSE 0 END) AS ok
         FROM prospect_calls WHERE user_id = ? AND date(created_at) = ?`,
        owner,
        today,
      ),
      first<{ n: number }>(`SELECT COUNT(*) AS n FROM prospects WHERE owner_id = ? AND do_not_contact = 0 AND stage IN (${OPEN})`, owner),
      manager ? team() : Promise.resolve([] as { id: number; name: string; role: string }[]),
    ]);
    return {
      calls: { ok: callsToday?.ok ?? 0, today: callsToday?.n ?? 0 },
      due,
      fresh,
      manager,
      me: { id: me.id, name: `${me.first_name} ${me.last_name}` },
      open: open?.n ?? 0,
      owner,
      rdv,
      team: people,
      today,
    };
  });

/* ---------- one prospect ---------- */

export const prospectFn = createServerFn({ method: "GET" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    const me = await requireStaff("crm");
    const p = await first<
      QueueItem & {
        channel: string | null;
        website: string | null;
        address: string | null;
        source_label: string | null;
        source_url: string | null;
        do_not_contact: number;
        notes: string | null;
        owner: string | null;
        owner_phone: string | null;
        owner_email: string | null;
      }
    >(
      `SELECT p.*, c.kind, c.first_name, c.last_name, c.company, c.phone, c.email, c.city, c.notes,
              u.first_name || ' ' || u.last_name AS owner, u.phone AS owner_phone, u.email AS owner_email
       FROM prospects p JOIN contacts c ON c.id = p.contact_id LEFT JOIN users u ON u.id = p.owner_id WHERE p.contact_id = ?`,
      data.id,
    );
    if (!p) throw new ProError("Prospect introuvable.", "notfound");
    const [calls, notes, people] = await Promise.all([
      all<{ id: number; outcome: string; note: string | null; followup: string | null; created_at: string; author: string | null }>(
        `SELECT k.id, k.outcome, k.note, k.followup, k.created_at, u.first_name || ' ' || u.last_name AS author
         FROM prospect_calls k LEFT JOIN users u ON u.id = k.user_id WHERE k.contact_id = ? ORDER BY k.id DESC LIMIT 30`,
        data.id,
      ),
      all<{ id: number; kind: string; body: string; due_at: string | null; done: number; created_at: string }>(
        "SELECT id, kind, body, due_at, done, created_at FROM contact_notes WHERE contact_id = ? ORDER BY id DESC LIMIT 20",
        data.id,
      ),
      isManager(me.role) ? team() : Promise.resolve([] as { id: number; name: string; role: string }[]),
    ]);
    const seg = segmentOf(p.kind);
    const s = SCRIPTS[seg];
    // Messages are signed by the person making the call.
    const vars = {
      commercial: `${me.first_name} ${me.last_name}`.trim(),
      contact: p.first_name || null,
      email: me.email,
      societe: p.company,
      tel: me.phone,
    };
    return {
      calls,
      canEmail: mailReady() && Boolean(p.email),
      manager: isManager(me.role),
      notes,
      prospect: p,
      script: {
        ...s,
        close: fill(s.close, vars),
        emailBody: fill(s.emailBody, vars),
        emailSubject: fill(s.emailSubject, vars),
        opener: fill(s.opener, vars),
        segment: seg,
        whatsapp: fill(s.whatsapp, vars),
      },
      team: people,
      today: todayIso(),
    };
  });

/* ---------- one click after the call ---------- */

export const logCallFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      contactId: id,
      date: day.nullable().optional(),
      email: z.string().max(160).optional(),
      mobile: z.string().max(40).optional(),
      note: z.string().max(2000).optional(),
      outcome: z.enum(keysOf(CALL_OUTCOMES)),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    const p = await first<{ attempts: number; stage: string; do_not_contact: number }>(
      "SELECT attempts, stage, do_not_contact FROM prospects WHERE contact_id = ?",
      data.contactId,
    );
    if (!p) throw new ProError("Prospect introuvable.", "notfound");
    const note = clean(data.note, 2000);
    let stage = p.stage;
    let next: string | null = null;
    let attempts = p.attempts;
    let dnc = p.do_not_contact;
    let reminder: { kind: string; body: string; due: string } | null = null;
    switch (data.outcome) {
      case "pas_repondu":
        attempts += 1;
        if (attempts >= MAX_ATTEMPTS) {
          stage = "perdu";
        } else {
          stage = p.stage === "a_appeler" ? "a_appeler" : p.stage;
          next = workingDays(attempts === 1 ? 1 : 2);
        }
        break;
      case "rappeler":
        stage = "a_rappeler";
        next = data.date ?? workingDays(2);
        reminder = { body: `[Prospection] Rappeler${note ? ` : ${note}` : ""}`, due: next, kind: "appel" };
        break;
      case "interesse":
        stage = "interesse";
        next = data.date ?? workingDays(3);
        reminder = { body: `[Prospection] Relancer après l'envoi de la présentation${note ? ` : ${note}` : ""}`, due: next, kind: "appel" };
        break;
      case "rdv":
        if (!data.date) throw new ProError("Indiquez la date du rendez-vous.");
        stage = "rdv";
        next = data.date;
        reminder = { body: `[Prospection] Rendez-vous au showroom${note ? ` : ${note}` : ""}`, due: next, kind: "rdv" };
        break;
      case "pas_interesse":
      case "mauvais_numero":
        stage = "perdu";
        break;
      case "stop":
        stage = "stop";
        dnc = 1;
        break;
    }
    const label = CALL_OUTCOMES[data.outcome];
    const stmts: { sql: string; args: (string | number | null)[] }[] = [
      {
        args: [data.contactId, me.id, data.outcome, note],
        sql: "INSERT INTO prospect_calls (contact_id, user_id, outcome, note) VALUES (?, ?, ?, ?)",
      },
      {
        args: [stage, next, attempts, data.outcome, dnc, data.contactId],
        sql: `UPDATE prospects SET stage = ?, next_call_at = ?, attempts = ?, last_outcome = ?, last_call_at = datetime('now'),
              do_not_contact = ?, updated_at = datetime('now') WHERE contact_id = ?`,
      },
      // Earlier prospecting reminders for this contact are closed: only the newest one stays open.
      {
        args: [data.contactId],
        sql: "UPDATE contact_notes SET done = 1 WHERE contact_id = ? AND done = 0 AND body LIKE '[Prospection]%'",
      },
      {
        args: [data.contactId, me.id, `Appel de prospection : ${label}${note ? ` — ${note}` : ""}`],
        sql: "INSERT INTO contact_notes (contact_id, user_id, kind, body) VALUES (?, ?, 'appel', ?)",
      },
      {
        args: [data.outcome === "stop" ? "inactif" : null, data.contactId],
        sql: "UPDATE contacts SET status = COALESCE(?, status), updated_at = datetime('now') WHERE id = ?",
      },
    ];
    // Mobile or e-mail obtained during the call: the follow-up can go out right away. The old number is kept in the notes.
    const email = clean(data.email, 160)?.toLowerCase() ?? null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ProError("Adresse e-mail invalide.");
    const mobile = clean(data.mobile, 40);
    if (mobile)
      stmts.push({
        args: [mobile, mobile, data.contactId],
        sql: `UPDATE contacts SET notes = TRIM(COALESCE(notes, '') || CASE WHEN phone IS NOT NULL AND phone != ? THEN char(10) || 'Ancien numéro : ' || phone ELSE '' END), phone = ? WHERE id = ?`,
      });
    if (email) stmts.push({ args: [email, data.contactId], sql: "UPDATE contacts SET email = ? WHERE id = ?" });
    if (reminder)
      stmts.push({
        args: [data.contactId, me.id, reminder.kind, reminder.body, reminder.due],
        sql: "INSERT INTO contact_notes (contact_id, user_id, kind, body, due_at) VALUES (?, ?, ?, ?, ?)",
      });
    await batch(stmts);
    return { next, stage };
  });

/** Records the follow-up the rep sent (WhatsApp opened on the phone, or e-mail sent by the site). */
export const sendFollowupFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      body: z.string().max(6000).optional(),
      channel: z.enum(keysOf(CHANNELS)),
      contactId: id,
      subject: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    const c = await first<{ email: string | null; first_name: string | null; last_name: string | null; company: string | null; do_not_contact: number }>(
      "SELECT c.email, c.first_name, c.last_name, c.company, p.do_not_contact FROM contacts c JOIN prospects p ON p.contact_id = c.id WHERE c.id = ?",
      data.contactId,
    );
    if (!c) throw new ProError("Prospect introuvable.", "notfound");
    if (c.do_not_contact) throw new ProError("Ce contact a demandé à ne plus être sollicité.");
    let sent = true;
    if (data.channel === "email") {
      if (!c.email) throw new ProError("Ce prospect n'a pas d'adresse e-mail.");
      if (!mailReady()) throw new ProError("L'envoi d'e-mails n'est pas configuré sur le site.");
      const subject = clean(data.subject, 200);
      const body = clean(data.body, 6000);
      if (!subject || !body) throw new ProError("L'objet et le message sont obligatoires.");
      sent = await sendMail({
        replyTo: { email: me.email, name: `${me.first_name} ${me.last_name}` },
        subject,
        text: body,
        to: [{ email: c.email, name: [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company || undefined }],
      });
      if (!sent) throw new ProError("L'e-mail n'a pas pu être envoyé. Réessayez ou envoyez-le depuis votre messagerie.");
    }
    const label = CHANNELS[data.channel];
    await batch([
      {
        args: [data.contactId, me.id, data.channel === "email" ? "email" : data.channel === "whatsapp" ? "whatsapp" : "appel", `Suivi envoyé par ${label}`],
        sql: "INSERT INTO contact_notes (contact_id, user_id, kind, body) VALUES (?, ?, ?, ?)",
      },
      {
        args: [data.channel, data.contactId],
        sql: `UPDATE prospect_calls SET followup = ? WHERE id = (SELECT MAX(id) FROM prospect_calls WHERE contact_id = ?)`,
      },
      { args: [data.channel, data.contactId], sql: "UPDATE prospects SET channel = ?, updated_at = datetime('now') WHERE contact_id = ?" },
    ]);
    return { sent };
  });

/* ---------- edit a prospect ---------- */

export const saveProspectFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      address: z.string().max(200).optional(),
      channel: z.enum(keysOf(CHANNELS)).nullable().optional(),
      contactId: id,
      next_call_at: day.nullable().optional(),
      owner_id: z.number().int().positive().nullable().optional(),
      priority: z.number().int().min(1).max(3),
      stage: z.enum(keysOf(PROSPECT_STAGES)),
      website: z.string().max(200).optional(),
      why: z.string().max(600).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    const cur = await first<{ owner_id: number | null }>("SELECT owner_id FROM prospects WHERE contact_id = ?", data.contactId);
    if (!cur) throw new ProError("Prospect introuvable.", "notfound");
    // Only the manager moves a prospect to another rep.
    const owner = isManager(me.role) && data.owner_id !== undefined ? data.owner_id : cur.owner_id;
    await run(
      `UPDATE prospects SET stage = ?, priority = ?, next_call_at = ?, channel = ?, why = ?, website = ?, address = ?, owner_id = ?,
       do_not_contact = CASE WHEN ? = 'stop' THEN 1 ELSE do_not_contact END, updated_at = datetime('now') WHERE contact_id = ?`,
      data.stage,
      data.priority,
      data.next_call_at ?? null,
      data.channel ?? null,
      clean(data.why, 600),
      clean(data.website, 200),
      clean(data.address, 200),
      owner,
      data.stage,
      data.contactId,
    );
    if (owner !== cur.owner_id) await run("UPDATE contacts SET owner_id = ? WHERE id = ?", owner, data.contactId);
    return { ok: true };
  });

/* ---------- manager: list, assign, import, stats ---------- */

export const prospectListFn = createServerFn({ method: "GET" })
  .validator(
    z.object({
      kind: z.string().max(20).optional(),
      owner: z.string().max(10).optional(),
      page: z.number().int().min(1).optional(),
      q: z.string().max(80).optional(),
      stage: z.string().max(20).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const me = await requireStaff("crm");
    const PAGE = 60;
    const owner = data.owner === "aucun" ? -1 : data.owner ? Number(data.owner) || null : null;
    const q = (data.q ?? "").trim().toLowerCase();
    const like = q ? `%${q}%` : null;
    const where = `WHERE (? IS NULL OR p.stage = ?) AND (? IS NULL OR c.kind = ?)
      AND (? IS NULL OR (? = -1 AND p.owner_id IS NULL) OR p.owner_id = ?)
      AND (? IS NULL OR lower(COALESCE(c.company,'') || ' ' || COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'') || ' ' || COALESCE(c.phone,'') || ' ' || COALESCE(c.city,'')) LIKE ?)`;
    const args = [data.stage ?? null, data.stage ?? null, data.kind ?? null, data.kind ?? null, owner, owner, owner, like, like];
    const page = data.page ?? 1;
    const [rows, total, stages, people, perRep] = await Promise.all([
      all<QueueItem & { owner: string | null }>(
        `${QUEUE_SELECT.replace("FROM prospects p JOIN contacts c ON c.id = p.contact_id", ", u.first_name || ' ' || u.last_name AS owner FROM prospects p JOIN contacts c ON c.id = p.contact_id LEFT JOIN users u ON u.id = p.owner_id")}
         ${where} ORDER BY p.priority, p.updated_at DESC LIMIT ? OFFSET ?`,
        ...args,
        PAGE,
        (page - 1) * PAGE,
      ),
      first<{ n: number }>(`SELECT COUNT(*) AS n FROM prospects p JOIN contacts c ON c.id = p.contact_id ${where}`, ...args),
      all<{ stage: string; n: number }>("SELECT stage, COUNT(*) AS n FROM prospects GROUP BY stage"),
      team(),
      all<{ user_id: number; name: string; today: number; week: number; ok_week: number; rdv_week: number; queue: number }>(
        `SELECT u.id AS user_id, u.first_name || ' ' || u.last_name AS name,
          (SELECT COUNT(*) FROM prospect_calls k WHERE k.user_id = u.id AND date(k.created_at) = date('now')) AS today,
          (SELECT COUNT(*) FROM prospect_calls k WHERE k.user_id = u.id AND k.created_at >= datetime('now','-7 days')) AS week,
          (SELECT COUNT(*) FROM prospect_calls k WHERE k.user_id = u.id AND k.created_at >= datetime('now','-7 days') AND k.outcome = 'interesse') AS ok_week,
          (SELECT COUNT(*) FROM prospect_calls k WHERE k.user_id = u.id AND k.created_at >= datetime('now','-7 days') AND k.outcome = 'rdv') AS rdv_week,
          (SELECT COUNT(*) FROM prospects p WHERE p.owner_id = u.id AND p.do_not_contact = 0 AND p.stage IN (${OPEN})) AS queue
         FROM users u WHERE u.role IN ('admin','vendeur') AND u.status = 'active' ORDER BY u.first_name`,
      ),
    ]);
    return {
      manager: isManager(me.role),
      page,
      pages: Math.max(1, Math.ceil((total?.n ?? 0) / PAGE)),
      perRep,
      rows,
      stages: Object.fromEntries(stages.map((s) => [s.stage, s.n])) as Record<string, number>,
      team: people,
      total: total?.n ?? 0,
    };
  });

export const assignProspectsFn = createServerFn({ method: "POST" })
  .validator(z.object({ ids: z.array(id).min(1).max(500), ownerId: id.nullable() }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    if (!isManager(me.role)) throw new ProError("Seul un administrateur répartit les prospects.", "forbidden");
    const marks = data.ids.map(() => "?").join(",");
    await batch([
      { args: [data.ownerId, ...data.ids], sql: `UPDATE prospects SET owner_id = ?, updated_at = datetime('now') WHERE contact_id IN (${marks})` },
      { args: [data.ownerId, ...data.ids], sql: `UPDATE contacts SET owner_id = ? WHERE id IN (${marks})` },
    ]);
    await audit(me, "crm", "Prospects répartis", `${data.ids.length} prospect(s)`);
    return { ok: true };
  });

/** Existing professional contacts of the CRM put back in the call queue. */
export const prospectsFromCrmFn = createServerFn({ method: "POST" })
  .validator(z.object({ kinds: z.array(z.enum(keysOf(CONTACT_KINDS))).min(1), months: z.number().int().min(0).max(60), ownerId: id.nullable() }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    if (!isManager(me.role)) throw new ProError("Seul un administrateur ajoute des prospects en masse.", "forbidden");
    const marks = data.kinds.map(() => "?").join(",");
    const rows = await all<{ id: number; owner_id: number | null }>(
      `SELECT c.id, c.owner_id FROM contacts c
       WHERE c.kind IN (${marks}) AND c.status != 'inactif' AND (c.phone IS NOT NULL OR c.email IS NOT NULL)
         AND NOT EXISTS (SELECT 1 FROM prospects p WHERE p.contact_id = c.id)
         AND NOT EXISTS (SELECT 1 FROM sales s WHERE s.contact_id = c.id AND s.status NOT IN ('annulee','transfert') AND s.sold_at >= date('now', ?))`,
      ...data.kinds,
      `-${data.months} months`,
    );
    const stmts = rows.map((r) => ({
      args: [r.id, data.ownerId ?? r.owner_id ?? null] as (number | null)[],
      sql: "INSERT OR IGNORE INTO prospects (contact_id, owner_id, stage, priority, source_label, why) VALUES (?, ?, 'a_appeler', 2, 'CRM', 'Déjà dans le CRM : relance d''un contact pro.')",
    }));
    for (let i = 0; i < stmts.length; i += 200) await batch(stmts.slice(i, i + 200));
    await audit(me, "crm", "Prospects ajoutés depuis le CRM", `${rows.length} contact(s)`);
    return { added: rows.length };
  });

const HEADERS: Record<string, string> = {
  societe: "company", "société": "company", entreprise: "company", cabinet: "company", etablissement: "company", "établissement": "company", company: "company", nom: "company",
  contact: "contact", "nom du contact": "contact", interlocuteur: "contact", prenom: "first_name", "prénom": "first_name",
  type: "kind", categorie: "kind", "catégorie": "kind", cible: "kind",
  telephone: "phone", "téléphone": "phone", tel: "phone", "tél": "phone", gsm: "phone", mobile: "phone", phone: "phone",
  email: "email", "e-mail": "email", mail: "email",
  ville: "city", city: "city",
  site: "website", "site web": "website", website: "website",
  adresse: "address", address: "address",
  note: "why", notes: "why", pourquoi: "why", commentaire: "why",
  source: "source_url", lien: "source_url",
  priorite: "priority", "priorité": "priority",
};

function kindFrom(v: string | undefined): keyof typeof CONTACT_KINDS {
  const t = (v ?? "").toLowerCase();
  if (/archi/.test(t) && /int[ée]rieur/.test(t)) return "decorateur";
  if (/archi/.test(t)) return "architecte";
  if (/d[ée]co/.test(t)) return "decorateur";
  if (/promo|immobili/.test(t)) return "promoteur";
  if (/h[oô]tel|restau|riad|caf[ée]|chr/.test(t)) return "hotel";
  if (/entrepr|soci[ée]t|bureau/.test(t)) return "entreprise";
  return "autre";
}

/** Lists pasted from Excel (tab), or CSV (; or ,), with a header line. */
export const importProspectsFn = createServerFn({ method: "POST" })
  .validator(z.object({ defaultKind: z.enum(keysOf(CONTACT_KINDS)).optional(), ownerId: id.nullable(), source: z.string().max(80).optional(), text: z.string().max(400_000) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    if (!isManager(me.role)) throw new ProError("Seul un administrateur importe des listes.", "forbidden");
    const lines = data.text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) throw new ProError("Collez une ligne d'en-têtes puis au moins une ligne de prospect.");
    const sep = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
    const cols = lines[0].split(sep).map((h) => HEADERS[h.trim().toLowerCase().replace(/^"|"$/g, "")] ?? null);
    if (!cols.includes("company") && !cols.includes("contact")) throw new ProError("Il faut au moins une colonne « Société » ou « Contact ».");
    if (!cols.includes("phone") && !cols.includes("email")) throw new ProError("Il faut au moins une colonne « Téléphone » ou « E-mail ».");
    const existing = await all<{ phone: string | null; email: string | null; company: string | null }>("SELECT phone, email, company FROM contacts");
    const phones = new Set(existing.map((e) => normPhone(e.phone)).filter(Boolean));
    const emails = new Set(existing.map((e) => (e.email ?? "").toLowerCase()).filter(Boolean));
    let added = 0;
    let skipped = 0;
    const stmts: { sql: string; args: (string | number | null)[] }[] = [];
    for (const line of lines.slice(1)) {
      const cells = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
      const r: Record<string, string> = {};
      cols.forEach((k, i) => {
        if (k && cells[i]) r[k] = cells[i];
      });
      const phone = clean(r.phone, 40);
      const email = clean(r.email, 160)?.toLowerCase() ?? null;
      const company = clean(r.company, 120);
      const contact = clean(r.contact ?? r.first_name, 60);
      if ((!company && !contact) || (!phone && !email)) {
        skipped++;
        continue;
      }
      const np = normPhone(phone);
      if ((np && phones.has(np)) || (email && emails.has(email))) {
        skipped++;
        continue;
      }
      if (np) phones.add(np);
      if (email) emails.add(email);
      const kind = r.kind ? kindFrom(r.kind) : (data.defaultKind ?? "autre");
      stmts.push(
        {
          args: [kind, contact, company, email, phone, clean(r.city, 80), data.ownerId ?? null],
          sql: "INSERT INTO contacts (kind, first_name, company, email, phone, city, source, status, owner_id) VALUES (?, ?, ?, ?, ?, ?, 'prospection', 'prospect', ?)",
        },
        {
          args: [
            data.ownerId ?? null,
            Math.min(3, Math.max(1, Number(r.priority) || 2)),
            clean(r.why, 600),
            clean(r.website, 200),
            clean(r.address, 200),
            clean(data.source, 80) ?? "Liste importée",
            clean(r.source_url, 300),
          ],
          sql: "INSERT INTO prospects (contact_id, owner_id, stage, priority, why, website, address, source_label, source_url) VALUES (last_insert_rowid(), ?, 'a_appeler', ?, ?, ?, ?, ?, ?)",
        },
      );
      added++;
    }
    for (let i = 0; i < stmts.length; i += 200) await batch(stmts.slice(i, i + 200));
    await audit(me, "crm", "Liste de prospects importée", `${added} ajouté(s), ${skipped} ignoré(s)`);
    return { added, skipped };
  });

/** Shares every unassigned prospect between the chosen reps, highest priority first, in turn. */
export const distributeProspectsFn = createServerFn({ method: "POST" })
  .validator(z.object({ ownerIds: z.array(id).min(1).max(10) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    if (!isManager(me.role)) throw new ProError("Seul un administrateur répartit les prospects.", "forbidden");
    const rows = await all<{ contact_id: number }>(
      `SELECT contact_id FROM prospects WHERE owner_id IS NULL AND do_not_contact = 0 AND stage IN (${OPEN}) ORDER BY priority, created_at, contact_id`,
    );
    const stmts = rows.flatMap((r, i) => {
      const owner = data.ownerIds[i % data.ownerIds.length];
      return [
        { args: [owner, r.contact_id] as (number | null)[], sql: "UPDATE prospects SET owner_id = ?, updated_at = datetime('now') WHERE contact_id = ?" },
        { args: [owner, r.contact_id] as (number | null)[], sql: "UPDATE contacts SET owner_id = ? WHERE id = ?" },
      ];
    });
    for (let i = 0; i < stmts.length; i += 200) await batch(stmts.slice(i, i + 200));
    await audit(me, "crm", "Prospects répartis entre les commerciaux", `${rows.length} prospect(s)`);
    return { shared: rows.length };
  });
