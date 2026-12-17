import { first } from "../pro/db.server";

export async function salesFigures(from: string, to: string, vat: number) {
  const r = await first<{ n: number; ttc: number | null; disc: number | null }>(
    "SELECT COUNT(*) AS n, SUM(total_ttc) AS ttc, SUM(COALESCE(discount,0)) AS disc FROM sales WHERE status NOT IN ('annulee','transfert') AND sold_at BETWEEN ? AND ?",
    from,
    to,
  );
  const lines = await first<{ gross: number | null; cost: number | null; costed: number | null; missing: number | null; pieces: number | null }>(
    `SELECT SUM(l.qty * l.unit_price) AS gross,
            SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_cost END) AS cost,
            SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty * l.unit_price END) AS costed,
            SUM(CASE WHEN l.unit_cost IS NULL THEN 1 ELSE 0 END) AS missing, SUM(l.qty) AS pieces
     FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.status NOT IN ('annulee','transfert') AND s.sold_at BETWEEN ? AND ?`,
    from,
    to,
  );
  const ttc = r?.ttc ?? 0;
  const ht = ttc / (1 + vat / 100);
  // Margin on the lines whose purchase cost is known, after the share of discounts.
  const gross = lines?.gross ?? 0;
  const discountShare = gross > 0 ? (r?.disc ?? 0) * ((lines?.costed ?? 0) / gross) : 0;
  const costedHt = ((lines?.costed ?? 0) - discountShare) / (1 + vat / 100);
  const cost = lines?.cost ?? 0;
  return {
    avg: r?.n ? ttc / r.n : 0,
    cost,
    costedHt,
    count: r?.n ?? 0,
    ht,
    margin: costedHt - cost,
    marginRate: costedHt > 0 ? (costedHt - cost) / costedHt : null,
    missingCost: lines?.missing ?? 0,
    pieces: lines?.pieces ?? 0,
    ttc,
  };
}


/**
 * What is still to collect on a sale, the same everywhere (Ventes, Finance, Pilotage, conseils):
 * open sales only (acompte, à payer), minus payments and credit notes, sales kept out of the follow-up excluded.
 */
export function dueSql(a = "") {
  const p = a ? `${a}.` : "";
  const left = `MAX(0, ${p}total_ttc - COALESCE(${p}paid, 0) - COALESCE(${p}credit_ttc, 0))`;
  return `(CASE WHEN ${p}status IN ('acompte','a_payer') AND COALESCE(${p}collect_excluded, 0) = 0 AND ${left} > 1 THEN ${left} ELSE 0 END)`;
}
