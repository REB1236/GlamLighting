import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, clean, first, ProError, run } from "../pro/db.server";
import { linksOf } from "./company-link.server";
import { clientScore } from "./score.server";
import { CONTACT_KINDS, CONTACT_SOURCES, CONTACT_STATUS, keysOf, NOTE_KINDS } from "./options";

const id = z.number().int().positive();
const PAGE = 50;

export interface ContactRow {
  id: number;
  kind: string;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  source: string | null;
  status: string;
  owner_id: number | null;
  owner: string | null;
  updated_at: string;
  next_due: string | null;
  sales_total: number | null;
}

export function contactName(c: { first_name: string | null; last_name: string | null; company: string | null }) {
  return [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company || "Sans nom";
}

export const contactsFn = createServerFn({ method: "GET" })
  .validator(
    z.object({
      kind: z.string().max(20).optional(),
      page: z.number().int().min(1).optional(),
      q: z.string().max(80).optional(),
      sort: z.string().max(20).optional(),
      status: z.string().max(20).optional(),
    }),
  )
  .handler(async ({ data }) => {
    await requireStaff("crm");
    const ORDER: Record<string, string> = {
      achat_recent: "last_sale IS NULL, last_sale DESC, c.id DESC",
      ancien: "c.updated_at ASC, c.id ASC",
      ca_asc: "sales_total IS NULL, sales_total ASC, c.id DESC",
      ca_desc: "sales_total IS NULL, sales_total DESC, c.id DESC",
      nom: "lower(COALESCE(NULLIF(TRIM(COALESCE(c.last_name, '') || ' ' || COALESCE(c.first_name, '')), ''), c.company, '')) ASC",
      recent: "c.updated_at DESC, c.id DESC",
    };
    const orderBy = ORDER[data.sort ?? ""] ?? ORDER.recent;
    const q = (data.q ?? "").trim().toLowerCase();
    const like = q ? `%${q}%` : null;
    const where = `WHERE c.merged_into IS NULL AND (? IS NULL OR c.status = ?) AND (? IS NULL OR c.kind = ?)
       AND (? IS NULL OR lower(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '') || ' ' || COALESCE(c.company, '') || ' ' || COALESCE(c.email, '') || ' ' || COALESCE(c.phone, '') || ' ' || COALESCE(c.city, '')) LIKE ?)`;
    const args = [data.status ?? null, data.status ?? null, data.kind ?? null, data.kind ?? null, like, like];
    const page = data.page ?? 1;
    const [rows, total, counts] = await Promise.all([
      all<ContactRow>(
        `SELECT c.id, c.kind, c.first_name, c.last_name, c.company, c.email, c.phone, c.city, c.source, c.status, c.owner_id, c.updated_at,
                u.first_name || ' ' || u.last_name AS owner,
                (SELECT MIN(n.due_at) FROM contact_notes n WHERE n.contact_id = c.id AND n.done = 0 AND n.due_at IS NOT NULL) AS next_due,
                (SELECT SUM(s.total_ttc) FROM sales s WHERE s.contact_id = c.id AND s.status NOT IN ('annulee','transfert')) AS sales_total,
                (SELECT MAX(s.sold_at) FROM sales s WHERE s.contact_id = c.id AND s.status NOT IN ('annulee','transfert')) AS last_sale
         FROM contacts c LEFT JOIN users u ON u.id = c.owner_id
         ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
        ...args, PAGE, (page - 1) * PAGE,
      ),
      first<{ n: number }>(`SELECT COUNT(*) AS n FROM contacts c ${where}`, ...args),
      all<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM contacts WHERE merged_into IS NULL GROUP BY status"),
    ]);
    return {
      counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) as Record<string, number>,
      page,
      pages: Math.max(1, Math.ceil((total?.n ?? 0) / PAGE)),
      rows,
      total: total?.n ?? 0,
    };
  });

export const contactFn = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.number().int().min(0) }))
  .handler(async ({ data }) => {
    const me = await requireStaff("crm");
    const team = await all<{ id: number; name: string }>(
      "SELECT id, first_name || ' ' || last_name AS name FROM users WHERE role IN ('admin','vendeur') AND status = 'active' ORDER BY first_name",
    );
    const campaigns = await all<{ id: number; name: string }>("SELECT id, name FROM campaigns ORDER BY id DESC LIMIT 50");
    if (!data.id) return { campaigns, contact: null, links: { company: null, companySales: [], people: [] }, me: me.id, notes: [], sales: [], score: null, team };
    const contact = await first<ContactRow & { tags: string | null; notes: string | null; campaign_id: number | null; created_at: string; merged_into: number | null; direction_only: number; strategic: number; internal: number }>(
      "SELECT c.*, NULL AS owner, NULL AS next_due, NULL AS sales_total FROM contacts c WHERE c.id = ?",
      data.id,
    );
    if (!contact) throw new ProError("Contact introuvable.", "notfound");
    const [notes, sales] = await Promise.all([
      all<{ id: number; kind: string; body: string; due_at: string | null; done: number; created_at: string; author: string | null }>(
        `SELECT n.id, n.kind, n.body, n.due_at, n.done, n.created_at, u.first_name || ' ' || u.last_name AS author
         FROM contact_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.contact_id = ? ORDER BY n.id DESC`,
        data.id,
      ),
      all<{ id: number; number: string; sold_at: string; total_ttc: number; status: string }>(
        "SELECT id, number, sold_at, total_ttc, status FROM sales WHERE contact_id = ? ORDER BY sold_at DESC",
        data.id,
      ),
    ]);
    const [links, score] = await Promise.all([linksOf(data.id), clientScore(data.id)]);
    return { campaigns, contact, links, me: me.id, notes, sales, score, team };
  });

const contactShape = z.object({
  campaign_id: z.number().int().positive().nullable().optional(),
  city: z.string().max(80).optional(),
  company: z.string().max(120).optional(),
  email: z.string().max(160).optional(),
  first_name: z.string().max(60).optional(),
  id: z.number().int().min(0),
  kind: z.enum(keysOf(CONTACT_KINDS)),
  last_name: z.string().max(60).optional(),
  notes: z.string().max(4000).optional(),
  owner_id: z.number().int().positive().nullable().optional(),
  phone: z.string().max(40).optional(),
  source: z.enum(keysOf(CONTACT_SOURCES)).nullable().optional(),
  status: z.enum(keysOf(CONTACT_STATUS)),
  tags: z.string().max(200).optional(),
});

export const saveContactFn = createServerFn({ method: "POST" })
  .validator(contactShape)
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    const v = {
      city: clean(data.city, 80),
      company: clean(data.company, 120),
      email: clean(data.email, 160)?.toLowerCase() ?? null,
      first_name: clean(data.first_name, 60),
      last_name: clean(data.last_name, 60),
      notes: clean(data.notes, 4000),
      phone: clean(data.phone, 40),
      tags: clean(data.tags, 200),
    };
    if (!v.first_name && !v.last_name && !v.company) throw new ProError("Indiquez au moins un nom ou une société.");
    if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) throw new ProError("Adresse e-mail invalide.");
    if (data.id) {
      const r = await run(
        `UPDATE contacts SET kind = ?, first_name = ?, last_name = ?, company = ?, email = ?, phone = ?, city = ?, source = ?, campaign_id = ?,
         status = ?, owner_id = ?, tags = ?, notes = ?, updated_at = datetime('now') WHERE id = ?`,
        data.kind, v.first_name, v.last_name, v.company, v.email, v.phone, v.city, data.source ?? null, data.campaign_id ?? null,
        data.status, data.owner_id ?? null, v.tags, v.notes, data.id,
      );
      if (!r.changes) throw new ProError("Contact introuvable.", "notfound");
      await audit(me, "crm", "Contact modifié", [v.first_name, v.last_name, v.company].filter(Boolean).join(" "));
      return { id: data.id };
    }
    const r = await run(
      `INSERT INTO contacts (kind, first_name, last_name, company, email, phone, city, source, campaign_id, status, owner_id, tags, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      data.kind, v.first_name, v.last_name, v.company, v.email, v.phone, v.city, data.source ?? null, data.campaign_id ?? null,
      data.status, data.owner_id ?? me.id, v.tags, v.notes,
    );
    await audit(me, "crm", "Contact créé", [v.first_name, v.last_name, v.company].filter(Boolean).join(" "));
    return { id: r.id };
  });

export const deleteContactFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("settings", "edit");
    await run("DELETE FROM contact_notes WHERE contact_id = ?", data.id);
    await run("UPDATE sales SET contact_id = NULL WHERE contact_id = ?", data.id);
    await run("DELETE FROM contacts WHERE id = ?", data.id);
    await audit(me, "crm", "Contact supprimé", `#${data.id}`);
    return { ok: true };
  });

export const addContactNoteFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      body: z.string().trim().min(1, "Écrivez la note.").max(4000),
      contactId: id,
      due_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      kind: z.enum(keysOf(NOTE_KINDS)),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    if (!(await first("SELECT id FROM contacts WHERE id = ?", data.contactId))) throw new ProError("Contact introuvable.", "notfound");
    await run(
      "INSERT INTO contact_notes (contact_id, user_id, kind, body, due_at) VALUES (?, ?, ?, ?, ?)",
      data.contactId,
      me.id,
      data.kind,
      data.body,
      data.due_at ?? null,
    );
    await run("UPDATE contacts SET updated_at = datetime('now') WHERE id = ?", data.contactId);
    return { ok: true };
  });

export const setNoteDoneFn = createServerFn({ method: "POST" })
  .validator(z.object({ done: z.boolean(), id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireStaff("crm", "edit");
    await run("UPDATE contact_notes SET done = ? WHERE id = ?", data.done ? 1 : 0, data.id);
    return { ok: true };
  });

export const followUpsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("crm");
  const [notes, quotes] = await Promise.all([
    all<{ id: number; contact_id: number; kind: string; body: string; due_at: string; first_name: string | null; last_name: string | null; company: string | null; phone: string | null; author: string | null }>(
      `SELECT n.id, n.contact_id, n.kind, n.body, n.due_at, c.first_name, c.last_name, c.company, c.phone, u.first_name || ' ' || u.last_name AS author
       FROM contact_notes n JOIN contacts c ON c.id = n.contact_id LEFT JOIN users u ON u.id = c.owner_id
       WHERE NOT (c.direction_only = 1 AND n.body LIKE '[Prospection]%') AND n.done = 0 AND n.due_at IS NOT NULL ORDER BY n.due_at`,
    ),
    all<{ id: number; number: string; company: string; updated_at: string; status: string; total_ht: number | null }>(
      `SELECT q.id, q.number, c.name AS company, q.updated_at, q.status, q.total_ht FROM quotes q JOIN companies c ON c.id = q.company_id
       WHERE q.status = 'devis_envoye' AND q.updated_at < datetime('now', '-7 days') ORDER BY q.updated_at`,
    ),
  ]);
  return { notes, quotes };
});
