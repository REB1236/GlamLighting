/**
 * A person and the company they buy through (Bouchra Bouaddi at Sogea Maroc): two records kept apart, because each
 * invoice keeps its own name and ICE, but linked so the person's record shows the company and the client's whole value.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, run } from "../pro/db.server";
import { IS_COMPANY, type LinkedRecord, linkCompany, NAME, SALES } from "./company-link.server";

export type { LinkedRecord } from "./company-link.server";

const id = z.number().int().positive();

export const searchCompaniesFn = createServerFn({ method: "GET" })
  .validator(z.object({ exclude: id.optional(), q: z.string().min(2).max(80) }))
  .handler(async ({ data }) => {
    await requireStaff("crm");
    const like = `%${data.q.trim().toLowerCase()}%`;
    return all<LinkedRecord>(
      `SELECT k.id, ${NAME} AS name, k.kind, k.phone, CASE WHEN k.email LIKE '%@%monlum%' THEN NULL ELSE k.email END AS email,
         (k.ice IS NOT NULL AND TRIM(k.ice) != '') AS has_ice, ${SALES}
       FROM contacts k WHERE k.merged_into IS NULL AND ${IS_COMPANY} AND k.id != ?
         AND lower(COALESCE(k.first_name,'') || ' ' || COALESCE(k.last_name,'') || ' ' || COALESCE(k.company,'') || ' ' || COALESCE(k.phone,'') || ' ' || COALESCE(k.email,'')) LIKE ?
       ORDER BY sales_total IS NULL, sales_total DESC LIMIT 10`,
      data.exclude ?? 0,
      like,
    );
  });

export const linkCompanyFn = createServerFn({ method: "POST" })
  .validator(z.object({ companyId: id, personId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    const r = await linkCompany(data.personId, data.companyId);
    await audit(me, "crm", "Contact rattaché à sa société", `#${data.personId} → ${r.company}`);
    return r;
  });

export const unlinkCompanyFn = createServerFn({ method: "POST" })
  .validator(z.object({ personId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    await run("UPDATE contacts SET company_contact_id = NULL, updated_at = datetime('now') WHERE id = ?", data.personId);
    await audit(me, "crm", "Contact détaché de sa société", `#${data.personId}`);
    return { ok: true };
  });

/** From the duplicates screen: every person of the group is attached to the group's company. */
export const linkGroupFn = createServerFn({ method: "POST" })
  .validator(z.object({ companyId: id, personIds: z.array(id).min(1).max(30) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    let name = "";
    for (const p of data.personIds) name = (await linkCompany(p, data.companyId)).company;
    await audit(me, "crm", "Contacts rattachés à leur société", `${data.personIds.length} fiche(s) → ${name}`);
    return { company: name, linked: data.personIds.length };
  });
