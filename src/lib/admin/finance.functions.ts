import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, clean, first, ProError, run } from "../pro/db.server";
import { EXPENSE_CATEGORIES, keysOf } from "./options";
import { companySettings } from "./settings.server";
import { salesFigures } from "./finance.server";
import { stockValue } from "./stock.server";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.");
const id = z.number().int().positive();

function monthBounds(d = new Date()) {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const from = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
  return { from, to };
}

/** Same length period just before [from, to]. */
function previous(from: string, to: string) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  const len = b - a + 864e5;
  return { from: new Date(a - len).toISOString().slice(0, 10), to: new Date(a - 864e5).toISOString().slice(0, 10) };
}

export const financeFn = createServerFn({ method: "GET" })
  .validator(z.object({ from: date.optional(), to: date.optional() }))
  .handler(async ({ data }) => {
    await requireStaff("finance");
    const settings = await companySettings();
    const vat = settings.vat;
    const def = monthBounds();
    const from = data.from ?? def.from;
    const to = data.to ?? def.to;
    if (from > to) throw new ProError("La date de début doit précéder la date de fin.");
    const prev = previous(from, to);
    const [cur, before, expenses, expensesPrev, byCategory, pro, purchases, byBrand, byProduct, bySeller, byChannel, byPayment, months, due, stock] = await Promise.all([
      salesFigures(from, to, vat),
      salesFigures(prev.from, prev.to, vat),
      first<{ v: number | null }>("SELECT SUM(amount) AS v FROM expenses WHERE spent_at BETWEEN ? AND ?", from, to),
      first<{ v: number | null }>("SELECT SUM(amount) AS v FROM expenses WHERE spent_at BETWEEN ? AND ?", prev.from, prev.to),
      all<{ category: string; v: number }>("SELECT category, SUM(amount) AS v FROM expenses WHERE spent_at BETWEEN ? AND ? GROUP BY category ORDER BY v DESC", from, to),
      first<{ n: number; v: number | null }>(
        "SELECT COUNT(*) AS n, SUM(total_ht) AS v FROM orders WHERE status != 'annulee' AND date(created_at) BETWEEN ? AND ?",
        from,
        to,
      ),
      first<{ v: number | null }>(
        `SELECT SUM(l.qty * COALESCE(l.unit_cost,0)) + COALESCE((SELECT SUM(extra_costs) FROM purchases WHERE status != 'annulee' AND COALESCE(ordered_at, date(created_at)) BETWEEN ? AND ?),0) AS v
         FROM purchase_lines l JOIN purchases p ON p.id = l.purchase_id WHERE p.status != 'annulee' AND COALESCE(p.ordered_at, date(p.created_at)) BETWEEN ? AND ?`,
        from, to, from, to,
      ),
      all<{ brand: string | null; qty: number; ttc: number; cost: number | null; costed: number | null }>(
        `SELECT COALESCE(l.brand, 'Sans marque') AS brand, SUM(l.qty) AS qty, SUM(l.qty * l.unit_price) AS ttc,
                SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_cost END) AS cost, SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_price END) AS costed
         FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.status NOT IN ('annulee','transfert') AND s.sold_at BETWEEN ? AND ? GROUP BY 1 ORDER BY ttc DESC`,
        from, to,
      ),
      all<{ label: string; ref: string | null; product_id: number | null; qty: number; ttc: number }>(
        `SELECT l.label, l.ref, l.product_id, SUM(l.qty) AS qty, SUM(l.qty * l.unit_price) AS ttc
         FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.status NOT IN ('annulee','transfert') AND s.sold_at BETWEEN ? AND ? GROUP BY l.label, l.ref ORDER BY ttc DESC LIMIT 10`,
        from, to,
      ),
      all<{ name: string | null; n: number; ttc: number }>(
        `SELECT COALESCE(s.seller, u.first_name || ' ' || u.last_name) AS name, COUNT(*) AS n, SUM(s.total_ttc) AS ttc FROM sales s LEFT JOIN users u ON u.id = s.user_id
         WHERE s.status NOT IN ('annulee','transfert') AND s.sold_at BETWEEN ? AND ? GROUP BY 1 ORDER BY ttc DESC`,
        from, to,
      ),
      all<{ channel: string; n: number; ttc: number }>(
        "SELECT channel, COUNT(*) AS n, SUM(total_ttc) AS ttc FROM sales WHERE status NOT IN ('annulee','transfert') AND sold_at BETWEEN ? AND ? GROUP BY channel ORDER BY ttc DESC",
        from, to,
      ),
      all<{ payment: string | null; n: number; ttc: number }>(
        "SELECT payment, COUNT(*) AS n, SUM(total_ttc) AS ttc FROM sales WHERE status NOT IN ('annulee','transfert') AND sold_at BETWEEN ? AND ? GROUP BY payment ORDER BY ttc DESC",
        from, to,
      ),
      all<{ month: string; ttc: number | null; cost: number | null; costed: number | null; exp: number | null }>(
        `WITH m AS (
           SELECT substr(s.sold_at, 1, 7) AS month, l.qty * l.unit_price AS ttc, CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_cost END AS cost,
                  CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_price END AS costed, 0 AS exp
           FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.status NOT IN ('annulee','transfert') AND s.sold_at >= date('now', 'start of month', '-11 months')
           UNION ALL SELECT substr(spent_at, 1, 7), 0, NULL, NULL, amount FROM expenses WHERE spent_at >= date('now', 'start of month', '-11 months'))
         SELECT month, SUM(ttc) AS ttc, SUM(cost) AS cost, SUM(costed) AS costed, SUM(exp) AS exp FROM m GROUP BY month ORDER BY month`,
      ),
      first<{ v: number | null; n: number }>(
        "SELECT SUM(MAX(0, total_ttc - COALESCE(paid, 0) - COALESCE(credit_ttc, 0))) AS v, COUNT(*) AS n FROM sales WHERE status IN ('acompte','a_payer') AND collect_excluded = 0 AND MAX(0, total_ttc - COALESCE(paid, 0) - COALESCE(credit_ttc, 0)) > 1",
      ),
      stockValue(),
    ]);
    const k = 1 + vat / 100;
    const exp = expenses?.v ?? 0;
    return {
      before: { ...before, expenses: expensesPrev?.v ?? 0 },
      byBrand: byBrand.map((b) => ({ ...b, margin: b.costed != null && b.cost != null ? b.costed / k - b.cost : null })),
      byCategory,
      byChannel,
      byPayment,
      byProduct,
      bySeller,
      cur: { ...cur, expenses: exp, result: cur.margin - exp },
      due: { count: due?.n ?? 0, value: due?.v ?? 0 },
      from,
      months: months.map((m) => ({ ...m, margin: m.costed != null && m.cost != null ? m.costed / k - m.cost : null })),
      prev,
      pro: { count: pro?.n ?? 0, ht: pro?.v ?? 0 },
      purchases: purchases?.v ?? 0,
      stock,
      to,
      vat,
    };
  });

/* ---------- expenses ---------- */

export const expensesFn = createServerFn({ method: "GET" })
  .validator(z.object({ from: date.optional(), to: date.optional() }))
  .handler(async ({ data }) => {
    await requireStaff("finance");
    const def = monthBounds();
    const from = data.from ?? def.from;
    const to = data.to ?? def.to;
    const [rows, suppliers] = await Promise.all([
      all<{ id: number; spent_at: string; category: string; label: string; amount: number; supplier_id: number | null; supplier: string | null; notes: string | null }>(
        `SELECT e.id, e.spent_at, e.category, e.label, e.amount, e.supplier_id, s.name AS supplier, e.notes FROM expenses e LEFT JOIN suppliers s ON s.id = e.supplier_id
         WHERE e.spent_at BETWEEN ? AND ? ORDER BY e.spent_at DESC, e.id DESC`,
        from,
        to,
      ),
      all<{ id: number; name: string }>("SELECT id, name FROM suppliers ORDER BY name"),
    ]);
    return { from, rows, suppliers, to, total: rows.reduce((a, r) => a + r.amount, 0) };
  });

export const saveExpenseFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      amount: z.number().positive("Indiquez un montant.").max(1e9),
      category: z.enum(keysOf(EXPENSE_CATEGORIES)),
      id: z.number().int().min(0),
      label: z.string().trim().min(1, "Indiquez un libellé.").max(200),
      notes: z.string().max(2000).optional(),
      spent_at: date,
      supplier_id: z.number().int().positive().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("finance", "edit");
    if (data.id)
      await run(
        "UPDATE expenses SET spent_at = ?, category = ?, label = ?, amount = ?, supplier_id = ?, notes = ? WHERE id = ?",
        data.spent_at, data.category, data.label, data.amount, data.supplier_id ?? null, clean(data.notes, 2000), data.id,
      );
    else
      await run(
        "INSERT INTO expenses (spent_at, category, label, amount, supplier_id, notes, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
        data.spent_at, data.category, data.label, data.amount, data.supplier_id ?? null, clean(data.notes, 2000), me.id,
      );
    await audit(me, "finance", data.id ? "Dépense modifiée" : "Dépense ajoutée", `${data.label} : ${data.amount.toFixed(2)} MAD`);
    return { ok: true };
  });

export const deleteExpenseFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("finance", "edit");
    await run("DELETE FROM expenses WHERE id = ?", data.id);
    await audit(me, "finance", "Dépense supprimée", `#${data.id}`);
    return { ok: true };
  });
