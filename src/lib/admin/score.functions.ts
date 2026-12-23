import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { ProError, run } from "../pro/db.server";
import { DEFAULT_RULES, plain, rulesError, type Level, type ScoreRules } from "./score";
import { allScores, RULES_KEY } from "./score.server";

const PAGE = 50;

export const scoreListFn = createServerFn({ method: "GET" })
  .validator(
    z.object({
      etat: z.enum(["actifs", "dormants"]).optional(),
      niveau: z.enum(["A", "B", "C", "D"]).optional(),
      page: z.number().int().min(1).optional(),
      q: z.string().max(80).optional(),
      suivi: z.enum(["oui", "non"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const me = await requireStaff("crm");
    const { clients, rules } = await allScores();
    const limit = new Date();
    limit.setUTCFullYear(limit.getUTCFullYear() - 1);
    const year = limit.toISOString().slice(0, 10);
    const total = clients.reduce((s, c) => s + c.total, 0);
    const levels = (["A", "B", "C", "D"] as Level[]).map((level) => {
      const of = clients.filter((c) => c.level === level);
      const value = of.reduce((s, c) => s + c.total, 0);
      return { active: of.filter((c) => c.last_at >= year).length, level, n: of.length, share: total ? value / total : 0, value };
    });
    const q = plain((data.q ?? "").trim());
    const rows = clients.filter(
      (c) =>
        (!data.niveau || c.level === data.niveau) &&
        (!data.etat || (data.etat === "actifs") === c.last_at >= year) &&
        (!data.suivi || (data.suivi === "oui") === Boolean(c.queue_owner ?? c.owner)) &&
        (!q || plain(`${c.name} ${c.phone ?? ""} ${c.city ?? ""}`).includes(q)),
    );
    const page = Math.min(data.page ?? 1, Math.max(1, Math.ceil(rows.length / PAGE)));
    return {
      levels,
      manager: me.role === "admin",
      page,
      pages: Math.max(1, Math.ceil(rows.length / PAGE)),
      rows: rows.slice((page - 1) * PAGE, page * PAGE),
      rules,
      total: rows.length,
    };
  });

const steps = (n: number) => z.array(z.tuple([z.number().min(0).max(1e8), z.number().int().min(0).max(100)])).length(n);
const pts = z.number().int().min(0).max(100);

/** Changes the rules for every client at once, or goes back to the approved ones. */
export const saveScoreRulesFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      rules: z
        .object({
          amount: steps(DEFAULT_RULES.amount.length),
          kind: z.object({ particulier: pts, prescripteur: pts, societe: pts }),
          levels: z.object({ A: pts, B: pts, C: pts }),
          phone: pts,
          recency: steps(DEFAULT_RULES.recency.length),
          recencyElse: pts,
          visits: steps(DEFAULT_RULES.visits.length),
        })
        .nullable(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    if (me.role !== "admin") throw new ProError("Seul un administrateur change les règles du score.", "forbidden");
    if (data.rules) {
      const wrong = rulesError(data.rules as ScoreRules);
      if (wrong) throw new ProError(wrong);
      await run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", RULES_KEY, JSON.stringify(data.rules));
    } else await run("DELETE FROM settings WHERE key = ?", RULES_KEY);
    await audit(me, "crm", data.rules ? "Règles du score modifiées" : "Règles du score remises par défaut", data.rules ? JSON.stringify(data.rules) : null);
    return { ok: true };
  });

/** Client of the house (own company, family): no score, no call list. */
export const setInternalFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number().int().positive(), on: z.boolean() }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    if (me.role !== "admin") throw new ProError("Réservé aux administrateurs.", "forbidden");
    await run(
      `UPDATE contacts SET internal = ?, updated_at = datetime('now') WHERE COALESCE(company_contact_id, id) = (SELECT COALESCE(company_contact_id, id) FROM contacts WHERE id = ?)`,
      data.on ? 1 : 0,
      data.id,
    );
    await audit(me, "crm", data.on ? "Client interne" : "Client interne retiré", `#${data.id}`);
    return { ok: true };
  });
