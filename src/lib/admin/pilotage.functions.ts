import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireStaff } from "../pro/auth.server";
import { all, first } from "../pro/db.server";
import { companySettings } from "./settings.server";

/** Management view over all sales, imported history included: years, months, showrooms, sellers, brands, unpaid. */
export const pilotageFn = createServerFn({ method: "GET" })
  .validator(z.object({ year: z.number().int().min(2000).max(2100).optional(), showroom: z.string().max(80).optional() }))
  .handler(async ({ data }) => {
    await requireStaff("finance");
    const vat = (await companySettings()).vat || 20;
    const k = 1 + vat / 100;
    const years = (await all<{ y: string }>("SELECT DISTINCT substr(sold_at, 1, 4) AS y FROM sales WHERE status NOT IN ('annulee','transfert') ORDER BY y DESC")).map((r) => Number(r.y));
    const year = data.year ?? years[0] ?? new Date().getUTCFullYear();
    const sr = data.showroom ?? null;
    // Same period of the year before: up to the day of the last sale of the selected year.
    const last = (await first<{ d: string | null }>("SELECT MAX(sold_at) AS d FROM sales WHERE status NOT IN ('annulee','transfert') AND substr(sold_at, 1, 4) = ? AND (? IS NULL OR showroom = ?)", String(year), sr, sr))?.d ?? `${year}-12-31`;
    const cut = last.slice(5, 10);
    const W = "s.status NOT IN ('annulee','transfert') AND (? IS NULL OR s.showroom = ?)";
    const Y = `${W} AND substr(s.sold_at, 1, 4) = ?`;
    const ya = [sr, sr, String(year)];

    const [yearly, yearlyCost, months, showrooms, sellers, brands, products, ytdPrev, unpaid, unpaidByYear, open, clients, newClients, payments] = await Promise.all([
      all<{ y: string; n: number; ttc: number; disc: number | null }>(`SELECT substr(s.sold_at, 1, 4) AS y, COUNT(*) AS n, SUM(s.total_ttc) AS ttc, SUM(COALESCE(s.discount, 0)) AS disc FROM sales s WHERE ${W} GROUP BY y ORDER BY y`, sr, sr),
      all<{ y: string; cost: number | null; costed: number | null; gross: number | null }>(
        `SELECT substr(s.sold_at, 1, 4) AS y, SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_cost END) AS cost,
                SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_price END) AS costed, SUM(l.qty * l.unit_price) AS gross
         FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE ${W} GROUP BY y`,
        sr, sr,
      ),
      all<{ m: string; ttc: number; n: number }>(
        `SELECT substr(s.sold_at, 1, 7) AS m, SUM(s.total_ttc) AS ttc, COUNT(*) AS n FROM sales s WHERE ${W} AND substr(s.sold_at, 1, 4) IN (?, ?) GROUP BY m ORDER BY m`,
        sr, sr, String(year), String(year - 1),
      ),
      all<{ showroom: string | null; n: number; ttc: number }>(`SELECT s.showroom, COUNT(*) AS n, SUM(s.total_ttc) AS ttc FROM sales s WHERE s.status NOT IN ('annulee','transfert') AND substr(s.sold_at, 1, 4) = ? GROUP BY s.showroom ORDER BY ttc DESC`, String(year)),
      all<{ name: string | null; n: number; ttc: number; cost: number | null; costed: number | null }>(
        `SELECT COALESCE(s.seller, u.first_name || ' ' || u.last_name) AS name, COUNT(DISTINCT s.id) AS n, SUM(l.qty * l.unit_price) AS ttc,
                SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_cost END) AS cost, SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_price END) AS costed
         FROM sales s JOIN sale_lines l ON l.sale_id = s.id LEFT JOIN users u ON u.id = s.user_id WHERE ${Y} GROUP BY 1 ORDER BY ttc DESC LIMIT 15`,
        ...ya,
      ),
      all<{ brand: string | null; qty: number; ttc: number; cost: number | null; costed: number | null }>(
        `SELECT COALESCE(l.brand, 'Sans marque') AS brand, SUM(l.qty) AS qty, SUM(l.qty * l.unit_price) AS ttc,
                SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_cost END) AS cost, SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_price END) AS costed
         FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE ${Y} GROUP BY 1 ORDER BY ttc DESC LIMIT 15`,
        ...ya,
      ),
      all<{ label: string; ref: string | null; qty: number; ttc: number }>(
        `SELECT l.label, l.ref, SUM(l.qty) AS qty, SUM(l.qty * l.unit_price) AS ttc FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE ${Y} GROUP BY l.ref, l.label ORDER BY ttc DESC LIMIT 15`,
        ...ya,
      ),
      first<{ ttc: number | null; n: number }>(
        `SELECT SUM(s.total_ttc) AS ttc, COUNT(*) AS n FROM sales s WHERE ${W} AND s.sold_at BETWEEN ? AND ?`,
        sr, sr, `${year - 1}-01-01`, `${year - 1}-${cut}`,
      ),
      all<{ id: number; number: string; sold_at: string; customer: string | null; total_ttc: number; paid: number | null; showroom: string | null; seller: string | null; erp_status: string | null; collect_note: string | null }>(
        `SELECT s.id, s.number, s.sold_at, COALESCE(s.customer_name, TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, ''))) AS customer, MAX(0, s.total_ttc - COALESCE(s.paid, 0) - COALESCE(s.credit_ttc, 0)) AS total_ttc, s.paid, s.showroom, s.seller, s.erp_status, s.collect_note
         FROM sales s LEFT JOIN contacts c ON c.id = s.contact_id WHERE s.status = 'a_payer' AND s.collect_excluded = 0 AND MAX(0, s.total_ttc - COALESCE(s.paid, 0) - COALESCE(s.credit_ttc, 0)) > 1 AND (? IS NULL OR s.showroom = ?) ORDER BY 5 DESC LIMIT 40`,
        sr, sr,
      ),
      all<{ y: string; n: number; v: number }>(
        "SELECT substr(sold_at, 1, 4) AS y, COUNT(*) AS n, SUM(MAX(0, total_ttc - COALESCE(paid, 0) - COALESCE(credit_ttc, 0))) AS v FROM sales WHERE status = 'a_payer' AND collect_excluded = 0 AND MAX(0, total_ttc - COALESCE(paid, 0) - COALESCE(credit_ttc, 0)) > 1 AND (? IS NULL OR showroom = ?) GROUP BY y ORDER BY y DESC",
        sr, sr,
      ),
      all<{ id: number; number: string; sold_at: string; customer: string | null; total_ttc: number; showroom: string | null; seller: string | null; erp_status: string | null; collect_note: string | null }>(
        `SELECT s.id, s.number, s.sold_at, s.customer_name AS customer, MAX(0, s.total_ttc - COALESCE(s.paid, 0) - COALESCE(s.credit_ttc, 0)) AS total_ttc, s.showroom, s.seller, s.erp_status, s.collect_note FROM sales s
         WHERE s.status = 'acompte' AND s.collect_excluded = 0 AND MAX(0, s.total_ttc - COALESCE(s.paid, 0) - COALESCE(s.credit_ttc, 0)) > 1 AND (? IS NULL OR s.showroom = ?) ORDER BY 5 DESC LIMIT 40`,
        sr, sr,
      ),
      first<{ n: number }>(`SELECT COUNT(DISTINCT s.contact_id) AS n FROM sales s WHERE ${Y} AND s.contact_id IS NOT NULL`, ...ya),
      first<{ n: number; back: number }>(
        `WITH f AS (SELECT s.contact_id, MIN(s.sold_at) AS f FROM sales s WHERE ${W} AND s.contact_id IS NOT NULL GROUP BY s.contact_id)
         SELECT SUM(CASE WHEN substr(f.f, 1, 4) = ? THEN 1 ELSE 0 END) AS n,
                (SELECT COUNT(DISTINCT s.contact_id) FROM sales s JOIN f ON f.contact_id = s.contact_id WHERE ${Y} AND substr(f.f, 1, 4) < ?) AS back
         FROM f`,
        sr, sr, String(year), ...ya, String(year),
      ),
      all<{ payment: string | null; n: number; ttc: number }>(`SELECT s.payment, COUNT(*) AS n, SUM(s.total_ttc) AS ttc FROM sales s WHERE ${Y} GROUP BY s.payment ORDER BY ttc DESC`, ...ya),
    ]);

    const costBy = new Map(yearlyCost.map((c) => [c.y, c]));
    const perYear = yearly.map((r) => {
      const c = costBy.get(r.y);
      // Margin on the lines whose purchase cost is known, after their share of the order discounts, in HT.
      const share = c?.gross ? (c.costed ?? 0) / c.gross : 0;
      const costedHt = ((c?.costed ?? 0) - (r.disc ?? 0) * share) / k;
      const margin = c?.cost != null ? costedHt - c.cost : null;
      return { avg: r.n ? r.ttc / r.n : 0, margin, n: r.n, rate: margin != null && costedHt > 0 ? margin / costedHt : null, ttc: r.ttc, y: Number(r.y) };
    });
    const marginOf = (x: { cost: number | null; costed: number | null }) => (x.cost != null && x.costed ? (x.costed / k - x.cost) / (x.costed / k) : null);
    const writtenOff = await all<{ id: number; number: string; sold_at: string; customer: string | null; total_ttc: number; showroom: string | null; seller: string | null; erp_status: string | null; collect_note: string | null }>(
      `SELECT s.id, s.number, s.sold_at, s.customer_name AS customer, MAX(0, s.total_ttc - COALESCE(s.paid, 0) - COALESCE(s.credit_ttc, 0)) AS total_ttc, s.showroom, s.seller, s.erp_status, s.collect_note
       FROM sales s WHERE s.collect_excluded = 1 AND s.collect_note IS NOT NULL AND s.status NOT IN ('annulee','transfert') AND MAX(0, s.total_ttc - COALESCE(s.paid, 0) - COALESCE(s.credit_ttc, 0)) > 1
         AND (? IS NULL OR s.showroom = ?) ORDER BY 5 DESC LIMIT 60`,
      sr, sr,
    );
    const [dueRecent, unpaidByShowroom, transfers] = await Promise.all([
      first<{ n: number; v: number | null }>(
        "SELECT COUNT(*) AS n, SUM(MAX(0, total_ttc - COALESCE(paid, 0) - COALESCE(credit_ttc, 0))) AS v FROM sales WHERE status = 'a_payer' AND collect_excluded = 0 AND MAX(0, total_ttc - COALESCE(paid, 0) - COALESCE(credit_ttc, 0)) > 1 AND sold_at >= date('now', '-12 months') AND (? IS NULL OR showroom = ?)",
        sr, sr,
      ),
      all<{ showroom: string | null; n: number; v: number; last: string }>(
        "SELECT showroom, COUNT(*) AS n, SUM(MAX(0, total_ttc - COALESCE(paid, 0) - COALESCE(credit_ttc, 0))) AS v, MAX(sold_at) AS last FROM sales WHERE status = 'a_payer' AND collect_excluded = 0 AND MAX(0, total_ttc - COALESCE(paid, 0) - COALESCE(credit_ttc, 0)) > 1 AND (? IS NULL OR showroom = ?) GROUP BY showroom ORDER BY v DESC",
        sr, sr,
      ),
      all<{ y: string; n: number; v: number }>(
        "SELECT substr(sold_at, 1, 4) AS y, COUNT(*) AS n, SUM(total_ttc) AS v FROM sales WHERE status = 'transfert' AND (? IS NULL OR showroom = ?) GROUP BY y ORDER BY y DESC",
        sr, sr,
      ),
    ]);
    const showroomList = (await all<{ showroom: string }>("SELECT DISTINCT showroom FROM sales WHERE showroom IS NOT NULL ORDER BY showroom")).map((r) => r.showroom);

    return {
      brands: brands.map((b) => ({ ...b, rate: marginOf(b) })),
      clients: { active: clients?.n ?? 0, back: newClients?.back ?? 0, new: newClients?.n ?? 0 },
      cut,
      last,
      months,
      open,
      payments,
      perYear,
      products,
      sellers: sellers.map((s) => ({ ...s, rate: marginOf(s) })),
      showroom: sr,
      showroomList,
      showrooms,
      transfers,
      dueRecent: { n: dueRecent?.n ?? 0, v: dueRecent?.v ?? 0 },
      unpaid,
      unpaidByShowroom,
      writtenOff,
      unpaidByYear,
      vat,
      year,
      years,
      ytdPrev: { n: ytdPrev?.n ?? 0, ttc: ytdPrev?.ttc ?? 0 },
    };
  });
