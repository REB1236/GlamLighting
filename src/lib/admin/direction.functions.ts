/**
 * Strategic and sensitive clients: set aside from every call list, then activated one by one by an administrator,
 * who picks who follows them and writes the instructions. A company and the people attached to it are one client.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, batch, clean, first, ProError, run } from "../pro/db.server";
import { STRATEGIC_SOURCE } from "./prospection-options";

const id = z.number().int().positive();
const GROUP = "COALESCE(company_contact_id, id) = (SELECT COALESCE(company_contact_id, id) FROM contacts WHERE id = ?)";

async function admin(mode: "view" | "edit" = "edit") {
  const me = await requireStaff("crm", mode);
  if (me.role !== "admin") throw new ProError("Réservé aux administrateurs.", "forbidden");
  return me;
}

/** Classifies clients as strategic (set aside at once), or gives them back to the ordinary lists. */
export const setDirectionFn = createServerFn({ method: "POST" })
  .validator(z.object({ ids: z.array(id).min(1).max(200), on: z.boolean() }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await admin();
    const m = data.ids.map(() => "?").join(",");
    await run(
      `UPDATE contacts SET strategic = ?, direction_only = ?, updated_at = datetime('now') WHERE COALESCE(company_contact_id, id) IN
         (SELECT COALESCE(company_contact_id, id) FROM contacts WHERE id IN (${m}))`,
      data.on ? 1 : 0,
      data.on ? 1 : 0,
      ...data.ids,
    );
    await audit(me, "crm", data.on ? "Client stratégique mis de côté" : "Client retiré des stratégiques", data.ids.map((i) => `#${i}`).join(", ").slice(0, 400));
    return { ok: true };
  });

export interface StrategicRow {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  direction_only: number;
  strategic_brief: string | null;
  n: number;
  total: number | null;
  last_at: string | null;
  owner_id: number | null;
  owner: string | null;
  stage: string | null;
}

export const strategicListFn = createServerFn({ method: "GET" }).handler(async () => {
  await admin("view");
  const [rows, team] = await Promise.all([
    all<StrategicRow>(
      `SELECT c.id, COALESCE(NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), c.company, 'Contact #' || c.id) AS name,
         COALESCE(c.phone, c.mobile) AS phone, CASE WHEN c.email LIKE '%@%monlum%' THEN NULL ELSE c.email END AS email, c.direction_only, c.strategic_brief,
         COUNT(s.id) AS n, SUM(s.total_ttc) AS total, MAX(s.sold_at) AS last_at,
         p.owner_id, p.stage, u.first_name || ' ' || u.last_name AS owner
       FROM contacts c LEFT JOIN sales s ON s.contact_id = c.id AND s.status NOT IN ('annulee','transfert')
         LEFT JOIN prospects p ON p.contact_id = c.id LEFT JOIN users u ON u.id = p.owner_id
       WHERE c.strategic = 1 AND c.merged_into IS NULL GROUP BY c.id ORDER BY c.direction_only, total IS NULL, total DESC, name`,
    ),
    all<{ id: number; name: string }>(
      "SELECT id, first_name || ' ' || last_name AS name FROM users WHERE role IN ('admin','vendeur') AND status = 'active' ORDER BY role, first_name",
    ),
  ]);
  return { rows, team };
});

/** Puts one strategic client in the list of the chosen person, with its own script and instructions. */
export const activateStrategicFn = createServerFn({ method: "POST" })
  .validator(z.object({ brief: z.string().max(3000).optional(), id, ownerId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await admin();
    const c = await first<{ strategic: number }>("SELECT strategic FROM contacts WHERE id = ? AND merged_into IS NULL", data.id);
    if (!c?.strategic) throw new ProError("Cette fiche n'est pas classée stratégique.", "notfound");
    const owner = await first<{ name: string }>("SELECT first_name || ' ' || last_name AS name FROM users WHERE id = ? AND role IN ('admin','vendeur') AND status = 'active'", data.ownerId);
    if (!owner) throw new ProError("Choisissez la personne qui suivra ce client.");
    const stop = await first<{ d: number }>("SELECT do_not_contact AS d FROM prospects WHERE contact_id = ?", data.id);
    if (stop?.d) throw new ProError("Ce contact a demandé à ne plus être sollicité : il ne peut pas être activé.");
    const brief = clean(data.brief, 3000);
    await batch([
      { args: [data.id], sql: `UPDATE contacts SET direction_only = 0, updated_at = datetime('now') WHERE ${GROUP}` },
      { args: [brief, data.ownerId, data.id], sql: "UPDATE contacts SET strategic_brief = ?, owner_id = ? WHERE id = ?" },
      {
        args: [data.id, data.ownerId, STRATEGIC_SOURCE, "Client stratégique activé par la direction."],
        sql: `INSERT INTO prospects (contact_id, owner_id, stage, priority, source_label, why) VALUES (?, ?, 'a_appeler', 1, ?, ?)
              ON CONFLICT(contact_id) DO UPDATE SET owner_id = excluded.owner_id, source_label = excluded.source_label, why = excluded.why, priority = 1,
                stage = CASE WHEN prospects.stage = 'perdu' THEN 'a_appeler' ELSE prospects.stage END, updated_at = datetime('now')`,
      },
    ]);
    await audit(me, "crm", "Client stratégique activé", `#${data.id} → ${owner.name}`);
    return { owner: owner.name };
  });
