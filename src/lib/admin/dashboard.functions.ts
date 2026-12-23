import { createServerFn } from "@tanstack/react-start";

import { productById } from "../catalog.server";
import { requireStaff } from "../pro/auth.server";
import { all, first } from "../pro/db.server";
import { seesCosts } from "../pro/perms";
import { salesFigures } from "./finance.server";
import { companySettings } from "./settings.server";
import { objectiveStatus } from "./report.server";
import { lowStock, stockValue } from "./stock.server";

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

export const dashboardKpiFn = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireStaff("dashboard");
  const costs = seesCosts(me.role);
  const now = new Date();
  const today = iso(now);
  const monthStart = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
  const prevStart = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));
  // Same number of days into last month, to compare like with like.
  const prevSameDay = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, Math.min(now.getUTCDate(), new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).getUTCDate()))));
  const { vat } = await companySettings();
  const [day, month, prev, quotes, orders, low, followUps, newContacts, pending, recent, notes, services, siteRequests, deliveries, stock, top, days] = await Promise.all([
    salesFigures(today, today, vat),
    salesFigures(monthStart, today, vat),
    salesFigures(prevStart, prevSameDay, vat),
    all<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM quotes GROUP BY status"),
    first<{ n: number; v: number | null }>("SELECT COUNT(*) AS n, SUM(total_ht) AS v FROM orders WHERE status NOT IN ('livree','annulee')"),
    lowStock(8),
    first<{ n: number; late: number }>("SELECT COUNT(*) AS n, SUM(CASE WHEN due_at < date('now') THEN 1 ELSE 0 END) AS late FROM contact_notes WHERE done = 0 AND due_at IS NOT NULL AND due_at <= date('now')"),
    first<{ n: number }>("SELECT COUNT(*) AS n FROM contacts WHERE created_at >= ? AND ext_id IS NULL", monthStart),
    first<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE status = 'pending'"),
    all<{ id: number; number: string; sold_at: string; total_ttc: number; status: string; customer: string | null }>(
      `SELECT s.id, s.number, s.sold_at, s.total_ttc, s.status,
              COALESCE(s.customer_name, NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), c.company) AS customer
       FROM sales s LEFT JOIN contacts c ON c.id = s.contact_id ORDER BY s.sold_at DESC, s.id DESC LIMIT 6`,
    ),
    all<{ id: number; title: string; body: string | null; link: string | null; created_at: string }>(
      "SELECT id, title, body, link, created_at FROM notifications WHERE for_admin = 1 OR user_id = ? ORDER BY id DESC LIMIT 6",
      me.id,
    ),
    first<{ n: number }>("SELECT COUNT(*) AS n FROM service_requests WHERE status = 'nouvelle'"),
    first<{ n: number }>("SELECT COUNT(*) AS n FROM inquiries WHERE status = 'nouvelle'").catch(() => ({ n: 0 })),
    first<{ n: number }>("SELECT COUNT(*) AS n FROM sales WHERE status NOT IN ('annulee','transfert') AND delivery IN ('a_livrer','a_poser')"),
    costs ? stockValue() : Promise.resolve(null),
    all<{ product_id: number | null; label: string; qty: number; ttc: number }>(
      `SELECT l.product_id, l.label, SUM(l.qty) AS qty, SUM(l.qty * l.unit_price) AS ttc FROM sale_lines l JOIN sales s ON s.id = l.sale_id
       WHERE s.status NOT IN ('annulee','transfert') AND s.sold_at >= ? GROUP BY l.label ORDER BY ttc DESC LIMIT 5`,
      monthStart,
    ),
    all<{ day: string; ttc: number }>(
      "SELECT sold_at AS day, SUM(total_ttc) AS ttc FROM sales WHERE status NOT IN ('annulee','transfert') AND sold_at >= date('now','-29 days') GROUP BY sold_at ORDER BY sold_at",
    ),
  ]);
  const q = Object.fromEntries(quotes.map((r) => [r.status, r.n])) as Record<string, number>;
  const objective = await objectiveStatus(today);
  return {
    costs,
    days,
    objective,
    deliveries: deliveries?.n ?? 0,
    followUps: { due: followUps?.n ?? 0, late: followUps?.late ?? 0 },
    low: low.map((l) => ({ id: l.id, label: l.label, min_qty: l.min_qty, qty: l.qty })),
    month: { ...month, cost: costs ? month.cost : null, margin: costs ? month.margin : null, marginRate: costs ? month.marginRate : null },
    newContacts: newContacts?.n ?? 0,
    notes,
    orders: { open: orders?.n ?? 0, value: orders?.v ?? 0 },
    pendingAccounts: pending?.n ?? 0,
    prev: { count: prev.count, ttc: prev.ttc },
    quotes: { accepted: q.accepte ?? 0, toChase: q.devis_envoye ?? 0, toDo: (q.envoyee ?? 0) + (q.en_etude ?? 0) },
    recent,
    services: services?.n ?? 0,
    siteRequests: siteRequests?.n ?? 0,
    stock,
    today: { count: day.count, ttc: day.ttc },
    top: top.map((t) => ({ ...t, slug: t.product_id ? (productById(t.product_id)?.slug ?? null) : null })),
  };
});
