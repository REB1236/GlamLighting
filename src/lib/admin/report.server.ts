/** Evening report and monthly objective: database side (see report.functions.ts). */
import { all, first } from "../pro/db.server";

export const DEFAULT_OBJECTIVE = 500_000;
export const DEFAULT_AMBITION = 700_000;
/** From this day of the month on, being behind the objective raises the alert. */
export const ALERT_FROM_DAY = 15;
export const SHOWROOM = "Rabat Agdal";

export { ALERT_ACTION, ALERT_TITLE } from "./report-text";

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Opening days of the showroom (Monday to Saturday) between two dates, both included. */
export function openDays(from: string, to: string) {
  let n = 0;
  const d = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (d <= end) {
    if (d.getUTCDay() !== 0) n++;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return n;
}

export async function objectives() {
  const rows = await all<{ key: string; value: string }>("SELECT key, value FROM settings WHERE key IN ('objectif_mensuel_ttc', 'objectif_ambition_ttc')");
  const get = (k: string, d: number) => Number(rows.find((r) => r.key === k)?.value) || d;
  return { ambition: get("objectif_ambition_ttc", DEFAULT_AMBITION), target: get("objectif_mensuel_ttc", DEFAULT_OBJECTIVE) };
}

/**
 * Where the month stands against the objective, on the CA commandé TTC declared in the evening reports.
 * The expected amount is the objective spread over the opening days of the month.
 */
export async function objectiveStatus(today = iso(new Date())) {
  const monthStart = `${today.slice(0, 7)}-01`;
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const monthEnd = iso(new Date(Date.UTC(y, m, 0)));
  const { ambition, target } = await objectives();
  const [declared, erp, reports] = await Promise.all([
    first<{ ttc: number | null; n: number; sales: number | null; visitors: number | null }>(
      "SELECT SUM(sales_ttc) AS ttc, COUNT(*) AS n, SUM(sales_count) AS sales, SUM(visitors) AS visitors FROM daily_reports WHERE day >= ? AND day <= ?",
      monthStart,
      today,
    ),
    first<{ ttc: number | null }>(
      "SELECT SUM(total_ttc) AS ttc FROM sales WHERE status NOT IN ('annulee','transfert') AND sold_at >= ? AND sold_at <= ?",
      monthStart,
      today,
    ),
    first<{ last: string | null }>("SELECT MAX(day) AS last FROM daily_reports WHERE day >= ?", monthStart),
  ]);
  const total = openDays(monthStart, monthEnd);
  // Days counted up to the last report sent (or yesterday), so a report not yet sent tonight does not count as zero.
  const lastDay = reports?.last && reports.last < today ? reports.last : today;
  const elapsed = openDays(monthStart, lastDay);
  const cumul = declared?.ttc ?? 0;
  const expected = Math.round((target * elapsed) / total);
  const pace = elapsed ? (cumul / elapsed) * total : 0;
  const day = Number(today.slice(8, 10));
  const behind = cumul < expected;
  return {
    alert: day >= ALERT_FROM_DAY && behind,
    ambition,
    behind,
    cumul,
    elapsed,
    erp: erp?.ttc ?? 0,
    expected,
    /** Where the month ends at the current pace. */
    forecast: Math.round(pace),
    monthStart,
    openDaysLeft: Math.max(0, total - elapsed),
    /** What each remaining opening day must bring to reach the objective. */
    perDayNeeded: total > elapsed ? Math.max(0, Math.round((target - cumul) / (total - elapsed))) : 0,
    reports: declared?.n ?? 0,
    sales: declared?.sales ?? 0,
    target,
    today,
    totalOpenDays: total,
    visitors: declared?.visitors ?? 0,
  };
}

export type ObjectiveStatus = Awaited<ReturnType<typeof objectiveStatus>>;
