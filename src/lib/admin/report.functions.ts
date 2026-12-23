/**
 * Evening report of the showroom, filled in the back-office instead of the e-mail typed by hand:
 * visitors, sales, CA commandé TTC, and each opportunity as a CRM record with its follow-up.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { mailReady, sendMail } from "../site/mail.server";
import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, clean, first, ProError, run } from "../pro/db.server";
import { CONTACT_KINDS, keysOf } from "./options";
import { objectiveStatus, SHOWROOM } from "./report.server";
import { ALERT_ACTION, ALERT_TITLE } from "./report-text";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function frDay(iso: string) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

function mad(v: number) {
  return `${Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} MAD`;
}

function normPhone(p: string | null | undefined) {
  let d = (p ?? "").replace(/\D/g, "");
  if (d.startsWith("00212")) d = `0${d.slice(5)}`;
  else if (d.startsWith("212")) d = `0${d.slice(3)}`;
  else if (d.length === 9 && /^[5-8]/.test(d)) d = `0${d}`;
  return d;
}

export const reportPageFn = createServerFn({ method: "GET" })
  .validator(z.object({ day: day.optional() }))
  .handler(async ({ data }) => {
    const me = await requireStaff("crm");
    const today = todayIso();
    const d = data.day && data.day <= today ? data.day : today;
    const status = await objectiveStatus(today);
    const [report, month, erpDays, opps] = await Promise.all([
      first<{ id: number; day: string; visitors: number; sales_count: number; sales_ttc: number; notes: string | null; author: string | null; source: string; updated_at: string }>(
        `SELECT r.id, r.day, r.visitors, r.sales_count, r.sales_ttc, r.notes, r.source, r.updated_at, u.first_name || ' ' || u.last_name AS author
         FROM daily_reports r LEFT JOIN users u ON u.id = r.user_id WHERE r.day = ? AND r.showroom = ?`,
        d,
        SHOWROOM,
      ),
      all<{ day: string; visitors: number; sales_count: number; sales_ttc: number; opps: number; author: string | null; source: string }>(
        `SELECT r.day, r.visitors, r.sales_count, r.sales_ttc, r.source, u.first_name || ' ' || u.last_name AS author,
           (SELECT COUNT(*) FROM daily_report_opps o WHERE o.report_id = r.id) AS opps
         FROM daily_reports r LEFT JOIN users u ON u.id = r.user_id WHERE r.day >= ? AND r.showroom = ? ORDER BY r.day DESC`,
        status.monthStart,
        SHOWROOM,
      ),
      all<{ day: string; ttc: number; n: number }>(
        "SELECT sold_at AS day, SUM(total_ttc) AS ttc, COUNT(*) AS n FROM sales WHERE status NOT IN ('annulee','transfert') AND sold_at >= ? GROUP BY sold_at",
        status.monthStart,
      ),
      all<{ id: number; contact_id: number; name: string | null; phone: string | null; need: string | null; due_at: string | null }>(
        `SELECT o.id, o.contact_id, COALESCE(NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), c.company) AS name, c.phone, o.need, n.due_at
         FROM daily_report_opps o JOIN daily_reports r ON r.id = o.report_id LEFT JOIN contacts c ON c.id = o.contact_id
         LEFT JOIN contact_notes n ON n.id = o.note_id WHERE r.day = ? AND r.showroom = ? ORDER BY o.id`,
        d,
        SHOWROOM,
      ),
    ]);
    return {
      canEdit: me.role === "admin" || me.role === "vendeur",
      day: d,
      erpDays: Object.fromEntries(erpDays.map((e) => [e.day, { n: e.n, ttc: e.ttc }])) as Record<string, { n: number; ttc: number }>,
      month,
      opps,
      report,
      status,
      today,
    };
  });

const opp = z.object({
  email: z.string().max(160).optional(),
  followUp: day.optional(),
  kind: z.enum(keysOf(CONTACT_KINDS)),
  name: z.string().min(2).max(120),
  need: z.string().max(600).optional(),
  phone: z.string().max(40).optional(),
});

/** Saves the report of the day (one per day and showroom; a second save corrects it). */
export const saveReportFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      day,
      notes: z.string().max(2000).optional(),
      opps: z.array(opp).max(30),
      salesCount: z.number().int().min(0).max(500),
      salesTtc: z.number().min(0).max(50_000_000),
      visitors: z.number().int().min(0).max(5000),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    const today = todayIso();
    if (data.day > today) throw new ProError("On ne peut pas remplir le rapport d'un jour qui n'est pas encore passé.");
    if (me.role !== "admin" && data.day < new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10))
      throw new ProError("Ce rapport date de plus de 3 jours : demandez au gérant de le corriger.");
    if (data.salesCount === 0 && data.salesTtc > 0) throw new ProError("Un CA sans vente : indiquez le nombre de ventes.");
    if (data.salesCount > 0 && data.salesTtc === 0) throw new ProError("Des ventes sans CA : indiquez le CA commandé du jour.");
    for (const o of data.opps) {
      if (!clean(o.phone, 40) && !clean(o.email, 160)) throw new ProError(`Opportunité « ${o.name} » : il faut au moins un téléphone ou un e-mail.`);
      if (o.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email.trim())) throw new ProError(`Opportunité « ${o.name} » : e-mail invalide.`);
    }
    const existing = await first<{ id: number }>("SELECT id FROM daily_reports WHERE day = ? AND showroom = ?", data.day, SHOWROOM);
    await run(
      `INSERT INTO daily_reports (day, showroom, user_id, visitors, sales_count, sales_ttc, notes, source) VALUES (?, ?, ?, ?, ?, ?, ?, 'formulaire')
       ON CONFLICT(day, showroom) DO UPDATE SET user_id = excluded.user_id, visitors = excluded.visitors, sales_count = excluded.sales_count,
         sales_ttc = excluded.sales_ttc, notes = excluded.notes, source = 'formulaire', updated_at = datetime('now')`,
      data.day,
      SHOWROOM,
      me.id,
      data.visitors,
      data.salesCount,
      data.salesTtc,
      clean(data.notes, 2000),
    );
    const report = (await first<{ id: number }>("SELECT id FROM daily_reports WHERE day = ? AND showroom = ?", data.day, SHOWROOM))!;

    // Each opportunity becomes (or finds) a CRM record, with a dated follow-up note for the person who met them.
    const known = await all<{ id: number; phone: string | null; mobile: string | null; email: string | null }>(
      "SELECT id, phone, mobile, email FROM contacts WHERE merged_into IS NULL AND (phone IS NOT NULL OR mobile IS NOT NULL OR email IS NOT NULL)",
    );
    const byPhone = new Map<string, number>();
    const byMail = new Map<string, number>();
    for (const k of known) {
      for (const p of [k.phone, k.mobile]) {
        const n = normPhone(p);
        if (n.length >= 9 && !byPhone.has(n)) byPhone.set(n, k.id);
      }
      if (k.email && !byMail.has(k.email.toLowerCase())) byMail.set(k.email.toLowerCase(), k.id);
    }
    const lines: string[] = [];
    for (const o of data.opps) {
      const phone = clean(o.phone, 40);
      const email = clean(o.email, 160)?.toLowerCase() ?? null;
      const name = clean(o.name, 120)!;
      const need = clean(o.need, 600);
      const due = o.followUp ?? new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
      let contactId: number | null = (phone ? byPhone.get(normPhone(phone)) : undefined) ?? (email ? byMail.get(email) : undefined) ?? null;
      if (!contactId) {
        const [first_name, ...rest] = name.split(/\s+/);
        const pro = o.kind !== "particulier";
        const r = await first<{ id: number }>(
          `INSERT INTO contacts (kind, first_name, last_name, company, email, phone, source, status, owner_id, notes)
           VALUES (?, ?, ?, ?, ?, ?, 'showroom', 'prospect', ?, ?) RETURNING id`,
          o.kind,
          pro ? null : first_name,
          pro ? null : rest.join(" ") || null,
          pro ? name : null,
          email,
          phone,
          me.id,
          `Opportunité du showroom, ${frDay(data.day)}.`,
        );
        contactId = r!.id;
        if (phone) byPhone.set(normPhone(phone), contactId);
        if (email) byMail.set(email, contactId);
      }
      const note = await first<{ id: number }>(
        "INSERT INTO contact_notes (contact_id, user_id, kind, body, due_at) VALUES (?, ?, 'visite', ?, ?) RETURNING id",
        contactId,
        me.id,
        `Visite au showroom le ${frDay(data.day)}${need ? ` : ${need}` : ""}. Relancer.`,
        due,
      );
      await run("INSERT INTO daily_report_opps (report_id, contact_id, note_id, need) VALUES (?, ?, ?, ?)", report.id, contactId, note!.id, need);
      lines.push(`- ${name}${phone ? `, ${phone}` : ""}${need ? ` : ${need}` : ""} (relance le ${frDay(due)})`);
    }
    await audit(me, "crm", existing ? "Rapport du soir corrigé" : "Rapport du soir envoyé", frDay(data.day));

    // The recap goes to the managers, as the e-mail did.
    const status = await objectiveStatus(today);
    const opps = await first<{ n: number }>("SELECT COUNT(*) AS n FROM daily_report_opps WHERE report_id = ?", report.id);
    let mailed = false;
    if (mailReady()) {
      const admins = await all<{ email: string; first_name: string }>("SELECT email, first_name FROM users WHERE role = 'admin' AND status = 'active'");
      const text = [
        `Rapport de la journée du ${frDay(data.day)}${existing ? " (corrigé)" : ""}, showroom ${SHOWROOM}, par ${me.first_name} ${me.last_name}.`,
        "",
        `- Passages : ${data.visitors}`,
        `- Ventes : ${data.salesCount}`,
        `- CA commandé du jour : ${mad(data.salesTtc)} TTC`,
        `- Nouvelles opportunités : ${opps?.n ?? 0}`,
        ...(lines.length ? ["", "Opportunités ajoutées :", ...lines] : []),
        ...(data.notes ? ["", `Remarques : ${data.notes}`] : []),
        "",
        `CA commandé cumulé du mois : ${mad(status.cumul)} TTC, objectif ${mad(status.target)}.`,
        `Il fallait être à ${mad(status.expected)} à ce jour. Au rythme actuel, le mois finirait vers ${mad(status.forecast)}.`,
        ...(status.alert ? ["", ALERT_TITLE, ALERT_ACTION] : []),
        "",
        "Détail : https://glamlighting.ma/pro/admin/rapport-du-soir",
      ].join("\n");
      mailed = await sendMail({
        replyTo: { email: me.email, name: `${me.first_name} ${me.last_name}` },
        subject: `Rapport de la journée du ${frDay(data.day)}${existing ? " (corrigé)" : ""}`,
        text,
        to: admins.map((a) => ({ email: a.email, name: a.first_name })),
      });
    }
    return { mailed, opps: data.opps.length, updated: Boolean(existing) };
  });
