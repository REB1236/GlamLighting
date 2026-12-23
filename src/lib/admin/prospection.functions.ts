import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, batch, clean, first, ProError, run } from "../pro/db.server";
import { mailReady, sendMail } from "../site/mail.server";
import { CONTACT_KINDS, keysOf } from "./options";
import { CALL_OUTCOMES, CHANNELS, FOLLOWUP_DAYS, MAX_ATTEMPTS, OPEN_STAGES, PROSPECT_STAGES, RECOVERY_SOURCE, SEQUENCE_STAGES } from "./prospection-options";
import { clientScore } from "./score.server";
import { fill, FOLLOWUPS, RECOVERY, SCRIPTS, segmentOf, STRATEGIC } from "./prospection-scripts";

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

/** Date n calendar days after `from` (today by default), moved to Monday if it falls on a Sunday. */
function calendarDays(n: number, from?: string) {
  const d = from ? new Date(`${from.slice(0, 10)}T12:00:00Z`) : new Date();
  d.setUTCDate(d.getUTCDate() + n);
  if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** E-mails of the old system (@monluminaire and its misspellings) are placeholders, not real addresses. */
const REAL_EMAIL = "(c.email IS NOT NULL AND c.email NOT LIKE '%@%monlum%')";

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
  mobile: string | null;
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
  seq_step: number;
  source_label: string | null;
  company_contact_id: number | null;
  /** Revenue of the client since the beginning (every record of the same client), cancelled sales left out. */
  ca: number | null;
  last_buy: string | null;
}

/** Sales of a prospect: made in their name, their company's, or by the people attached to it. */
const CLIENT_SALES = `FROM sales s WHERE s.status NOT IN ('annulee','transfert') AND s.contact_id IN (SELECT y.id FROM contacts y
  WHERE y.merged_into IS NULL AND (y.id = COALESCE(c.company_contact_id, c.id) OR y.company_contact_id = COALESCE(c.company_contact_id, c.id)))`;

const QUEUE_SELECT = `SELECT p.contact_id, c.kind, c.first_name, c.last_name, c.company, c.phone, c.mobile, c.email, c.city,
  p.stage, p.priority, p.next_call_at, p.attempts, p.last_outcome, p.last_call_at, p.why, p.owner_id, p.seq_step, p.source_label, c.company_contact_id,
  (SELECT SUM(s.total_ttc) ${CLIENT_SALES}) AS ca, (SELECT MAX(s.sold_at) ${CLIENT_SALES}) AS last_buy
  FROM prospects p JOIN contacts c ON c.id = p.contact_id`;

/** A record, its company and the people attached to it: one client (three ? bound to the same id). */
const CLIENT_OF = `(SELECT y.id FROM contacts y WHERE y.merged_into IS NULL AND (y.id = ? OR y.company_contact_id = ?
  OR y.id = (SELECT z.company_contact_id FROM contacts z WHERE z.id = ?)))`;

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
        `${QUEUE_SELECT} WHERE c.direction_only = 0 AND p.owner_id = ? AND p.do_not_contact = 0 AND p.stage IN ('a_rappeler','interesse','devis')
         AND p.next_call_at IS NOT NULL AND p.next_call_at <= ? ORDER BY p.next_call_at, p.priority`,
        owner,
        today,
      ),
      // New prospects and unanswered ones whose retry date has come.
      all<QueueItem>(
        `${QUEUE_SELECT} WHERE c.direction_only = 0 AND p.owner_id = ? AND p.do_not_contact = 0 AND p.stage = 'a_appeler'
         AND (p.next_call_at IS NULL OR p.next_call_at <= ?) ORDER BY p.priority, p.attempts, COALESCE(ca, 0) DESC, p.created_at LIMIT 40`,
        owner,
        today,
      ),
      all<QueueItem>(
        `${QUEUE_SELECT} WHERE c.direction_only = 0 AND p.owner_id = ? AND p.stage = 'rdv' AND p.next_call_at >= ? ORDER BY p.next_call_at LIMIT 20`,
        owner,
        today,
      ),
      first<{ n: number; ok: number }>(
        `SELECT COUNT(*) AS n, SUM(CASE WHEN outcome IN ('interesse','rdv') THEN 1 ELSE 0 END) AS ok
         FROM prospect_calls WHERE user_id = ? AND date(created_at) = ?`,
        owner,
        today,
      ),
      first<{ n: number }>(`SELECT COUNT(*) AS n FROM prospects WHERE owner_id = ? AND do_not_contact = 0 AND stage IN (${OPEN}) AND contact_id NOT IN (SELECT id FROM contacts WHERE direction_only = 1)`, owner),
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
        direction_only: number;
        strategic: number;
        strategic_brief: string | null;
        seq_start: string | null;
        notes: string | null;
        owner: string | null;
        owner_phone: string | null;
        owner_email: string | null;
      }
    >(
      `SELECT p.*, c.kind, c.first_name, c.last_name, c.company, c.phone, c.mobile, c.email, c.city, c.notes, c.company_contact_id, c.direction_only, c.strategic, c.strategic_brief,
              u.first_name || ' ' || u.last_name AS owner, u.phone AS owner_phone, u.email AS owner_email
       FROM prospects p JOIN contacts c ON c.id = p.contact_id LEFT JOIN users u ON u.id = p.owner_id WHERE p.contact_id = ?`,
      data.id,
    );
    if (!p) throw new ProError("Prospect introuvable.", "notfound");
    const [calls, notes, people, buys, lastSales, brands] = await Promise.all([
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
      // What this contact already bought from GLAM (ERP sales linked to the contact).
      first<{ n: number; total: number | null; first_at: string | null; last_at: string | null }>(
        `SELECT COUNT(*) AS n, SUM(total_ttc) AS total, MIN(sold_at) AS first_at, MAX(sold_at) AS last_at
         FROM sales WHERE contact_id IN ${CLIENT_OF} AND status NOT IN ('annulee','transfert')`,
        data.id, data.id, data.id,
      ),
      all<{ id: number; number: string; sold_at: string; total_ttc: number; items: string | null }>(
        `SELECT s.id, s.number, s.sold_at, s.total_ttc,
           (SELECT group_concat(l.label, ' · ') FROM (SELECT label FROM sale_lines WHERE sale_id = s.id ORDER BY unit_price * qty DESC LIMIT 3) l) AS items
         FROM sales s WHERE s.contact_id IN ${CLIENT_OF} AND s.status NOT IN ('annulee','transfert') ORDER BY s.sold_at DESC LIMIT 6`,
        data.id, data.id, data.id,
      ),
      all<{ brand: string; total: number }>(
        `SELECT l.brand, SUM(l.unit_price * l.qty) AS total FROM sale_lines l JOIN sales s ON s.id = l.sale_id
         WHERE s.contact_id IN ${CLIENT_OF} AND s.status NOT IN ('annulee','transfert') AND l.brand IS NOT NULL AND l.brand != ''
         GROUP BY l.brand ORDER BY total DESC LIMIT 5`,
        data.id, data.id, data.id,
      ),
    ]);
    const seg = segmentOf(p.kind);
    const s = p.strategic ? STRATEGIC : SCRIPTS[seg];
    // Messages are signed by the person making the call.
    const vars = {
      commercial: `${me.first_name} ${me.last_name}`.trim(),
      contact: p.first_name || null,
      email: me.email,
      societe: p.company,
      tel: me.phone,
    };
    const recovery = p.source_label === RECOVERY_SOURCE && !p.strategic;
    // Follow-up due in the sequence: the message of the step the prospect is at (J2, J7, J15 or J30).
    const inSeq = !p.strategic && (SEQUENCE_STAGES as readonly string[]).includes(p.stage) && Boolean(p.seq_start) && p.seq_step < FOLLOWUP_DAYS.length;
    const stepDay = inSeq ? FOLLOWUP_DAYS[p.seq_step] : null;
    const tpl = stepDay ? FOLLOWUPS[stepDay] : null;
    const realEmail = p.email && !/@.*monlum/i.test(p.email) ? p.email : null;
    return {
      calls,
      score: await clientScore(data.id),
      canEmail: mailReady() && Boolean(realEmail),
      purchases: {
        brands,
        first_at: buys?.first_at ?? null,
        last_at: buys?.last_at ?? null,
        n: buys?.n ?? 0,
        sales: lastSales,
        total: buys?.total ?? 0,
      },
      recovery,
      relance: tpl && stepDay
        ? { day: stepDay, emailBody: fill(tpl.emailBody, vars), emailSubject: fill(tpl.emailSubject, vars), whatsapp: fill(tpl.whatsapp, vars) }
        : null,
      manager: isManager(me.role),
      notes,
      prospect: p,
      script: {
        ...s,
        close: fill(s.close, vars),
        emailBody: fill(s.emailBody, vars),
        emailSubject: fill(s.emailSubject, vars),
        angle: recovery ? (p.kind === "particulier" ? RECOVERY.anglePerson : RECOVERY.angle) : s.angle,
        opener: fill(recovery ? (p.kind === "particulier" ? RECOVERY.openerPerson : RECOVERY.opener) : s.opener, vars),
        questions: recovery ? (p.kind === "particulier" ? RECOVERY.questionsPerson : RECOVERY.questions) : s.questions,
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
    const p = await first<{ attempts: number; stage: string; do_not_contact: number; seq_start: string | null; seq_step: number; direction_only: number }>(
      "SELECT p.attempts, p.stage, p.do_not_contact, p.seq_start, p.seq_step, c.direction_only FROM prospects p JOIN contacts c ON c.id = p.contact_id WHERE p.contact_id = ?",
      data.contactId,
    );
    if (!p) throw new ProError("Prospect introuvable.", "notfound");
    if (p.direction_only) throw new ProError("Client stratégique mis de côté : seul un administrateur peut l'activer.");
    const note = clean(data.note, 2000);
    let stage = p.stage;
    let next: string | null = null;
    let attempts = p.attempts;
    let dnc = p.do_not_contact;
    let reminder: { kind: string; body: string; due: string } | null = null;
    let seqStart = p.seq_start;
    let seqStep = p.seq_step;
    const inSeq = (SEQUENCE_STAGES as readonly string[]).includes(p.stage) && Boolean(p.seq_start);
    /** Starts the J2 → J30 sequence from today's positive call. */
    const startSeq = (body: string) => {
      seqStart = todayIso();
      seqStep = 0;
      next = data.date ?? calendarDays(FOLLOWUP_DAYS[0]);
      reminder = { body: `[Prospection] ${body}${note ? ` : ${note}` : ""}`, due: next, kind: "appel" };
    };
    /** Moves to the next step of the sequence; after J30 without answer the prospect leaves the queue. */
    const nextStep = () => {
      seqStep += 1;
      if (seqStep >= FOLLOWUP_DAYS.length) {
        stage = "perdu";
        next = null;
        return;
      }
      const due = calendarDays(FOLLOWUP_DAYS[seqStep], seqStart ?? undefined);
      next = data.date ?? (due > todayIso() ? due : calendarDays(1));
      reminder = { body: `[Prospection] Relance J${FOLLOWUP_DAYS[seqStep]}${note ? ` : ${note}` : ""}`, due: next, kind: "appel" };
    };
    switch (data.outcome) {
      case "relance":
        if (!inSeq) throw new ProError("Aucune relance n'est en cours pour ce prospect.");
        nextStep();
        break;
      case "pas_repondu":
        if (inSeq) {
          nextStep();
          break;
        }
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
        startSeq("Relance J2 après l'envoi de la présentation");
        break;
      case "catalogue_demande":
        stage = "interesse";
        startSeq("Envoyer le catalogue, puis relance J2");
        break;
      case "devis_demande":
        stage = "devis";
        startSeq("Préparer et envoyer le devis, puis relance J2");
        break;
      case "deja_equipe":
        // Not now: back in the list in six months, unless another date was agreed.
        stage = "a_rappeler";
        seqStart = null;
        next = data.date ?? calendarDays(180);
        reminder = { body: `[Prospection] Déjà équipé : reprendre contact${note ? ` : ${note}` : ""}`, due: next, kind: "appel" };
        break;
      case "mauvais_interlocuteur":
        if (!note) throw new ProError("Notez le nom et, si possible, le numéro de la bonne personne.");
        next = data.date ?? workingDays(1);
        reminder = { body: `[Prospection] Appeler la bonne personne : ${note}`, due: next, kind: "appel" };
        break;
      case "rdv":
        if (!data.date) throw new ProError("Indiquez la date du rendez-vous.");
        stage = "rdv";
        seqStart = null;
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
        args: [stage, next, attempts, data.outcome, dnc, seqStart, seqStep, data.contactId],
        sql: `UPDATE prospects SET stage = ?, next_call_at = ?, attempts = ?, last_outcome = ?, last_call_at = datetime('now'),
              do_not_contact = ?, seq_start = ?, seq_step = ?, updated_at = datetime('now') WHERE contact_id = ?`,
      },
      // Earlier prospecting reminders for this contact are closed: only the newest one stays open.
      {
        args: [data.contactId],
        sql: "UPDATE contact_notes SET done = 1 WHERE contact_id = ? AND done = 0 AND body LIKE '[Prospection]%'",
      },
      {
        args: [data.contactId, me.id, data.outcome === "relance" ? "whatsapp" : "appel", `${data.outcome === "relance" ? "Prospection" : "Appel de prospection"} : ${label}${note ? ` — ${note}` : ""}`],
        sql: "INSERT INTO contact_notes (contact_id, user_id, kind, body) VALUES (?, ?, ?, ?)",
      },
      {
        args: [data.outcome === "stop" ? "inactif" : null, data.contactId],
        sql: "UPDATE contacts SET status = COALESCE(?, status), updated_at = datetime('now') WHERE id = ?",
      },
    ];
    // Mobile or e-mail obtained during the call: the follow-up can go out right away. A previous mobile is kept in the notes.
    const email = clean(data.email, 160)?.toLowerCase() ?? null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ProError("Adresse e-mail invalide.");
    const mobile = clean(data.mobile, 40);
    if (mobile)
      stmts.push({
        args: [mobile, mobile, data.contactId],
        sql: `UPDATE contacts SET notes = TRIM(COALESCE(notes, '') || CASE WHEN mobile IS NOT NULL AND mobile != ? THEN char(10) || 'Ancien mobile : ' || mobile ELSE '' END), mobile = ? WHERE id = ?`,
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
    const c = await first<{ email: string | null; first_name: string | null; last_name: string | null; company: string | null; do_not_contact: number; direction_only: number }>(
      "SELECT c.email, c.first_name, c.last_name, c.company, p.do_not_contact, c.direction_only FROM contacts c JOIN prospects p ON p.contact_id = c.id WHERE c.id = ?",
      data.contactId,
    );
    if (!c) throw new ProError("Prospect introuvable.", "notfound");
    if (c.direction_only) throw new ProError("Client stratégique mis de côté : seul un administrateur peut l'activer.");
    if (c.do_not_contact) throw new ProError("Ce contact a demandé à ne plus être sollicité.");
    let sent = true;
    if (data.channel === "email") {
      if (!c.email || /@.*monlum/i.test(c.email)) throw new ProError("Ce prospect n'a pas d'adresse e-mail valable.");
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
         ${where} ORDER BY p.priority, COALESCE(ca, 0) DESC, p.updated_at DESC LIMIT ? OFFSET ?`,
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
          (SELECT COUNT(*) FROM prospects p WHERE p.owner_id = u.id AND p.do_not_contact = 0 AND p.stage IN (${OPEN}) AND p.contact_id NOT IN (SELECT id FROM contacts WHERE direction_only = 1)) AS queue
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
      { args: [data.ownerId, ...data.ids], sql: `UPDATE prospects SET owner_id = ?, updated_at = datetime('now') WHERE contact_id IN (${marks}) AND contact_id NOT IN (SELECT id FROM contacts WHERE direction_only = 1)` },
      { args: [data.ownerId, ...data.ids], sql: `UPDATE contacts SET owner_id = ? WHERE id IN (${marks}) AND direction_only = 0` },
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
       WHERE c.merged_into IS NULL AND c.strategic = 0 AND c.internal = 0 AND c.kind IN (${marks}) AND c.status != 'inactif' AND (c.phone IS NOT NULL OR c.mobile IS NOT NULL OR ${REAL_EMAIL})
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
    const existing = await all<{ phone: string | null; mobile: string | null; email: string | null }>("SELECT phone, mobile, email FROM contacts");
    const phones = new Set(existing.flatMap((e) => [normPhone(e.phone), normPhone(e.mobile)]).filter(Boolean));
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
      `SELECT contact_id FROM prospects WHERE owner_id IS NULL AND do_not_contact = 0 AND stage IN (${OPEN}) AND contact_id NOT IN (SELECT id FROM contacts WHERE direction_only = 1) ORDER BY priority, created_at, contact_id`,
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

/* ---------- Revenue Recovery: professional clients with no purchase for 12 months ---------- */

export interface DormantRow {
  id: number;
  g: number;
  company_contact_id: number | null;
  kind: string;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  phone: string | null;
  mobile: string | null;
  email: string | null;
  city: string | null;
  n: number;
  total: number;
  first_at: string | null;
  last_at: string | null;
  stage: string | null;
  owner: string | null;
  last_call_at: string | null;
  do_not_contact: number | null;
  brands: string | null;
}

/** Professional contacts marked as clients, or with purchases, and nothing bought for 12 months. */
const realMail = (a: string) => `(${a}.email IS NOT NULL AND ${a}.email NOT LIKE '%@%monlum%')`;

/** The records that make one client: a company and the people attached to it (or a record alone). */
const MEMBERS = (g: string) => `(SELECT y.id FROM contacts y WHERE y.merged_into IS NULL AND (y.id = ${g} OR y.company_contact_id = ${g}))`;

/** The ERP files many companies as private persons: from this revenue on, any client is worth a call. */
const BIG_CLIENT = 20000;

/**
 * Professional clients, and big clients of any kind, with nothing bought for 12 months. A person attached to their company counts once:
 * one row, on the person, with the purchases made in both names.
 */
const DORMANT = `WITH b AS (
    SELECT contact_id, COUNT(*) AS n, SUM(total_ttc) AS total, MIN(sold_at) AS first_at, MAX(sold_at) AS last_at
    FROM sales WHERE contact_id IS NOT NULL AND status NOT IN ('annulee','transfert') GROUP BY contact_id
  ), grp AS (
    SELECT COALESCE(c.company_contact_id, c.id) AS g, SUM(COALESCE(b.n, 0)) AS n, SUM(COALESCE(b.total, 0)) AS total,
      MIN(b.first_at) AS first_at, MAX(b.last_at) AS last_at,
      MIN(CASE WHEN c.company_contact_id IS NOT NULL THEN c.id END) AS rep,
      MAX(CASE WHEN c.kind != 'particulier' THEN 1 ELSE 0 END) AS pro,
      MAX(CASE WHEN c.status = 'client' THEN 1 ELSE 0 END) AS is_client, MAX(c.direction_only) AS direction, MAX(c.strategic) AS strategic, MAX(c.internal) AS internal
    FROM contacts c LEFT JOIN b ON b.contact_id = c.id WHERE c.merged_into IS NULL GROUP BY 1
  ), d AS (
    SELECT r.id, grp.g, CASE WHEN r.kind = 'particulier' THEN co.kind ELSE r.kind END AS kind, r.first_name, r.last_name,
      CASE WHEN grp.rep IS NOT NULL THEN COALESCE(NULLIF(TRIM(COALESCE(co.first_name,'') || ' ' || COALESCE(co.last_name,'')), ''), co.company) ELSE r.company END AS company,
      COALESCE(r.phone, co.phone) AS phone, COALESCE(r.mobile, co.mobile) AS mobile,
      CASE WHEN ${realMail("r")} THEN r.email WHEN ${realMail("co")} THEN co.email END AS email, COALESCE(r.city, co.city) AS city,
      grp.n, grp.total, grp.first_at, grp.last_at, CASE WHEN grp.rep IS NOT NULL THEN co.id END AS company_contact_id
    FROM grp JOIN contacts r ON r.id = COALESCE(grp.rep, grp.g) JOIN contacts co ON co.id = grp.g
    WHERE grp.direction = 0 AND grp.strategic = 0 AND grp.internal = 0 AND (grp.pro = 1 OR grp.total >= ${BIG_CLIENT}) AND r.status != 'inactif' AND co.status != 'inactif' AND (grp.is_client = 1 OR grp.n > 0)
      AND (grp.last_at IS NULL OR grp.last_at < date('now', '-12 months'))
      AND (COALESCE(r.phone, co.phone, r.mobile, co.mobile) IS NOT NULL OR ${realMail("r")} OR ${realMail("co")})
  )`;

/** The queue entry of a client: on the person first, else on another record of the same client. */
const CLIENT_PROSPECT = `COALESCE((SELECT x.contact_id FROM prospects x WHERE x.contact_id = d.id), (SELECT x.contact_id FROM prospects x WHERE x.contact_id IN ${MEMBERS("d.g")} LIMIT 1))`;

export const recoveryListFn = createServerFn({ method: "GET" })
  .validator(
    z.object({
      kind: z.string().max(20).optional(),
      page: z.number().int().min(1).optional(),
      q: z.string().max(80).optional(),
      state: z.enum(["tous", "libres", "file"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const me = await requireStaff("crm");
    const PAGE = 50;
    const page = data.page ?? 1;
    const q = (data.q ?? "").trim().toLowerCase();
    const like = q ? `%${q}%` : null;
    const state = data.state ?? "tous";
    const where = `WHERE (? IS NULL OR d.kind = ?)
      AND (? = 'tous' OR (? = 'libres' AND p.contact_id IS NULL) OR (? = 'file' AND p.contact_id IS NOT NULL))
      AND (? IS NULL OR lower(COALESCE(d.company,'') || ' ' || COALESCE(d.first_name,'') || ' ' || COALESCE(d.last_name,'') || ' ' || COALESCE(d.phone,'') || ' ' || COALESCE(d.mobile,'')) LIKE ?)`;
    const args = [data.kind ?? null, data.kind ?? null, state, state, state, like, like];
    const from = `FROM d LEFT JOIN prospects p ON p.contact_id = ${CLIENT_PROSPECT} LEFT JOIN users u ON u.id = p.owner_id`;
    const [rows, total, kpi, back, people] = await Promise.all([
      all<DormantRow>(
        `${DORMANT} SELECT d.*, p.stage, u.first_name || ' ' || u.last_name AS owner, p.last_call_at, p.do_not_contact,
           (SELECT group_concat(brand, ', ') FROM (SELECT l.brand FROM sale_lines l JOIN sales s ON s.id = l.sale_id
              WHERE s.contact_id IN ${MEMBERS("d.g")} AND s.status NOT IN ('annulee','transfert') AND l.brand IS NOT NULL AND l.brand != ''
              GROUP BY l.brand ORDER BY SUM(l.unit_price * l.qty) DESC LIMIT 3)) AS brands
         ${from} ${where} ORDER BY d.total DESC, d.last_at DESC LIMIT ? OFFSET ?`,
        ...args,
        PAGE,
        (page - 1) * PAGE,
      ),
      first<{ n: number }>(`${DORMANT} SELECT COUNT(*) AS n ${from} ${where}`, ...args),
      first<{ n: number; value: number; with_history: number; queued: number; called: number; rdv: number }>(
        `${DORMANT} SELECT COUNT(*) AS n, SUM(d.total) AS value, SUM(CASE WHEN d.n > 0 THEN 1 ELSE 0 END) AS with_history,
           SUM(CASE WHEN p.contact_id IS NOT NULL THEN 1 ELSE 0 END) AS queued,
           SUM(CASE WHEN p.last_call_at IS NOT NULL THEN 1 ELSE 0 END) AS called,
           SUM(CASE WHEN p.stage = 'rdv' THEN 1 ELSE 0 END) AS rdv
         FROM d LEFT JOIN prospects p ON p.contact_id = ${CLIENT_PROSPECT}`,
      ),
      // Sales made by clients put back in the queue, after the day they were added: the revenue recovered.
      first<{ n: number; clients: number; value: number }>(
        `SELECT COUNT(*) AS n, COUNT(DISTINCT pc) AS clients, SUM(total_ttc) AS value FROM (
           SELECT DISTINCT s.id, s.total_ttc, p.contact_id AS pc FROM prospects p
           JOIN contacts y ON y.merged_into IS NULL AND (y.id = p.contact_id OR y.company_contact_id = p.contact_id
             OR y.id = (SELECT z.company_contact_id FROM contacts z WHERE z.id = p.contact_id))
           JOIN sales s ON s.contact_id = y.id
           WHERE p.source_label = ? AND s.status NOT IN ('annulee','transfert') AND s.sold_at >= date(p.created_at))`,
        RECOVERY_SOURCE,
      ),
      team(),
    ]);
    return {
      kpi: {
        back: { clients: back?.clients ?? 0, n: back?.n ?? 0, value: back?.value ?? 0 },
        called: kpi?.called ?? 0,
        n: kpi?.n ?? 0,
        queued: kpi?.queued ?? 0,
        rdv: kpi?.rdv ?? 0,
        value: kpi?.value ?? 0,
        withHistory: kpi?.with_history ?? 0,
      },
      manager: isManager(me.role),
      page,
      pages: Math.max(1, Math.ceil((total?.n ?? 0) / PAGE)),
      rows,
      team: people,
      total: total?.n ?? 0,
    };
  });

function mad(v: number) {
  return `${Math.round(v).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} MAD`;
}

function frDate(iso: string | null) {
  return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";
}

/** Puts the chosen dormant clients in the call queue of one rep, or shares them in turn between several. */
export const recoveryAddFn = createServerFn({ method: "POST" })
  .validator(z.object({ ids: z.array(id).min(1).max(500), ownerIds: z.array(id).min(1).max(10) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    if (!isManager(me.role)) throw new ProError("Seul un administrateur répartit les clients à relancer.", "forbidden");
    const marks = data.ids.map(() => "?").join(",");
    const rows = await all<DormantRow>(
      `${DORMANT} SELECT d.*, NULL AS stage, NULL AS owner, NULL AS last_call_at, NULL AS do_not_contact,
         (SELECT x.contact_id FROM prospects x WHERE x.contact_id IN ${MEMBERS("d.g")} AND x.contact_id != d.id LIMIT 1) AS other_queue,
         (SELECT group_concat(brand, ', ') FROM (SELECT l.brand FROM sale_lines l JOIN sales s ON s.id = l.sale_id
            WHERE s.contact_id IN ${MEMBERS("d.g")} AND s.status NOT IN ('annulee','transfert') AND l.brand IS NOT NULL AND l.brand != ''
            GROUP BY l.brand ORDER BY SUM(l.unit_price * l.qty) DESC LIMIT 3)) AS brands
       FROM d WHERE d.id IN (${marks}) ORDER BY d.total DESC`,
      ...data.ids,
    );
    const open = OPEN_STAGES.map((s) => `'${s}'`).join(",");
    const todo = (rows as (DormantRow & { other_queue: number | null })[]).filter((r) => !r.other_queue);
    const stmts = todo.flatMap((r, i) => {
      const owner = data.ownerIds[i % data.ownerIds.length];
      const why = r.n
        ? `${r.kind === "particulier" ? "Ancien client" : "Client pro"} : ${r.n > 1 ? `${r.n} achats pour ${mad(r.total)} TTC, du ${frDate(r.first_at)} au ${frDate(r.last_at)}` : `1 achat de ${mad(r.total)} TTC le ${frDate(r.last_at)}`}.${r.brands ? ` Marques : ${r.brands}.` : ""} Plus rien depuis.`
        : "Client pro selon l'ERP, sans achat rattaché à sa fiche ces 12 derniers mois.";
      return [
        {
          args: [r.id, owner, RECOVERY_SOURCE, why] as (string | number | null)[],
          // Already in the queue and still open: moved to the chosen rep and flagged as recovery. Closed ones (lost, stop) stay as they are.
          sql: `INSERT INTO prospects (contact_id, owner_id, stage, priority, source_label, why) VALUES (?, ?, 'a_appeler', 1, ?, ?)
                ON CONFLICT(contact_id) DO UPDATE SET owner_id = excluded.owner_id, source_label = excluded.source_label, why = excluded.why,
                  priority = 1, updated_at = datetime('now')
                WHERE prospects.do_not_contact = 0 AND prospects.stage IN (${open})`,
        },
        {
          args: [owner, r.id] as (string | number | null)[],
          sql: "UPDATE contacts SET owner_id = ? WHERE id = ? AND EXISTS (SELECT 1 FROM prospects WHERE contact_id = contacts.id AND do_not_contact = 0)",
        },
      ];
    });
    for (let i = 0; i < stmts.length; i += 200) await batch(stmts.slice(i, i + 200));
    await audit(me, "crm", "Clients pros dormants mis en relance", `${todo.length} client(s)`);
    return { added: todo.length, ignored: data.ids.length - todo.length };
  });
