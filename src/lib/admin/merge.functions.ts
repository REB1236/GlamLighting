import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, batch, first, ProError, run } from "../pro/db.server";
import { type DupContact, findDuplicates, merge, mergeStatements, pickMaster, undoMerge } from "./merge.server";

const id = z.number().int().positive();

function onlyAdmin(role: string) {
  if (role !== "admin") throw new ProError("Seul un administrateur fusionne des contacts.", "forbidden");
}

function slim(c: DupContact) {
  return {
    city: c.city,
    company: c.company,
    created_at: c.created_at,
    email: c.email && !/@.*monlum/i.test(c.email) ? c.email : null,
    company_contact_id: c.company_contact_id,
    ext_id: c.ext_id,
    first_name: c.first_name,
    has_ice: c.has_ice,
    id: c.id,
    kind: c.kind,
    last_name: c.last_name,
    last_sale: c.last_sale,
    mobile: c.mobile,
    phone: c.phone,
    sales_n: c.sales_n,
    sales_total: c.sales_total,
    status: c.status,
  };
}

/** Overview of the duplicates: sure groups (merged in one click) and possible ones (one by one). */
export const duplicatesFn = createServerFn({ method: "GET" })
  .validator(z.object({ page: z.number().int().min(1).optional() }))
  .handler(async ({ data }) => {
    const me = await requireStaff("crm");
    const PAGE = 20;
    const { possible, sure, total } = await findDuplicates();
    const page = data.page ?? 1;
    const [merged, log] = await Promise.all([
      first<{ n: number }>("SELECT COUNT(*) AS n FROM contacts WHERE merged_into IS NOT NULL"),
      all<{ id: number; master_id: number; dup_ids: string; rule: string; created_at: string; undone_at: string | null; author: string | null; name: string | null }>(
        `SELECT m.id, m.master_id, m.dup_ids, m.rule, m.created_at, m.undone_at, u.first_name || ' ' || u.last_name AS author,
           COALESCE(NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), c.company) AS name
         FROM contact_merges m LEFT JOIN users u ON u.id = m.user_id LEFT JOIN contacts c ON c.id = m.master_id ORDER BY m.id DESC LIMIT 30`,
      ),
    ]);
    return {
      contacts: total,
      log,
      manager: me.role === "admin",
      merged: merged?.n ?? 0,
      page,
      pages: Math.max(1, Math.ceil(possible.length / PAGE)),
      possible: possible.slice((page - 1) * PAGE, page * PAGE).map((g) => ({ ...g, contacts: g.contacts.map(slim), master: pickMaster(g.contacts).id })),
      possibleCount: possible.length,
      sureCount: sure.length,
      sureExtra: sure.reduce((s, g) => s + g.contacts.length - 1, 0),
      sureSample: sure.slice(0, 5).map((g) => ({ ...g, contacts: g.contacts.map(slim), master: pickMaster(g.contacts).id })),
    };
  });

/** Merges the next sure groups; the screen calls it again until none is left. */
export const mergeSureFn = createServerFn({ method: "POST" })
  .validator(z.object({ limit: z.number().int().min(1).max(150) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    onlyAdmin(me.role);
    const { sure } = await findDuplicates();
    const todo = sure.slice(0, data.limit);
    let groups = 0;
    let extra = 0;
    // A few groups per transaction: each batch is all-or-nothing.
    for (let i = 0; i < todo.length; i += 15) {
      const stmts = [];
      for (const g of todo.slice(i, i + 15)) {
        const master = pickMaster(g.contacts);
        const dups = g.contacts.filter((c) => c.id !== master.id).map((c) => c.id);
        stmts.push(...(await mergeStatements(master.id, dups, "auto : même nom et même téléphone ou e-mail", me.id)));
        groups++;
        extra += dups.length;
      }
      await batch(stmts);
    }
    if (groups) await audit(me, "crm", "Doublons sûrs fusionnés", `${groups} groupe(s), ${extra} fiche(s) rattachée(s)`);
    return { extra, groups, left: sure.length - groups };
  });

/** One group merged by hand: the person chose the master and which records are the same. */
export const mergeGroupFn = createServerFn({ method: "POST" })
  .validator(z.object({ dupIds: z.array(id).min(1).max(30), masterId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    onlyAdmin(me.role);
    await merge(data.masterId, data.dupIds, "manuelle", me.id);
    await audit(me, "crm", "Contacts fusionnés", `${data.dupIds.length + 1} fiches → #${data.masterId}`);
    return { ok: true };
  });

/** "Ce ne sont pas les mêmes": the group stops being proposed, and its people are never merged automatically. */
export const dismissGroupFn = createServerFn({ method: "POST" })
  .validator(z.object({ ids: z.array(id).min(2).max(30), key: z.string().max(4000) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    onlyAdmin(me.role);
    const stmts = [{ args: [data.key, me.id] as (string | number)[], sql: "INSERT OR IGNORE INTO contact_dup_dismissed (key, user_id) VALUES (?, ?)" }];
    for (let i = 0; i < data.ids.length; i++)
      for (let j = i + 1; j < data.ids.length; j++)
        stmts.push({ args: [Math.min(data.ids[i], data.ids[j]), Math.max(data.ids[i], data.ids[j]), me.id], sql: "INSERT OR IGNORE INTO contact_not_dup (a, b, user_id) VALUES (?, ?, ?)" });
    await batch(stmts);
    return { ok: true };
  });

export const undoMergeFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    onlyAdmin(me.role);
    const r = await undoMerge(data.id, me.id);
    await audit(me, "crm", "Fusion de contacts annulée", `fusion #${data.id}`);
    await run("UPDATE contacts SET updated_at = datetime('now') WHERE id IN (SELECT master_id FROM contact_merges WHERE id = ?)", data.id);
    return r;
  });
