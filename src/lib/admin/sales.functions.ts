import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { normText } from "../catalog.server";
import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, clean, first, nextNumber, ProError, run } from "../pro/db.server";
import { seesCosts } from "../pro/perms";
import { DELIVERY, keysOf, PAYMENTS, SALE_CHANNELS, SALE_STATUS } from "./options";
import { dueSql } from "./finance.server";
import { writeSale } from "./sales.server";

const id = z.number().int().positive();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.");
const PAGE = 50;

export const salesFn = createServerFn({ method: "GET" })
  .validator(
    z.object({
      from: date.optional(),
      page: z.number().int().min(1).optional(),
      q: z.string().max(80).optional(),
      sort: z.string().max(20).optional(),
      status: z.string().max(20).optional(),
      to: date.optional(),
    }),
  )
  .handler(async ({ data }) => {
    await requireStaff("commandes");
    const ORDER: Record<string, string> = {
      ancien: "s.sold_at ASC, s.id ASC",
      client: "lower(COALESCE(NULLIF(s.customer_name, ''), c.last_name, c.company, '')) ASC, s.sold_at DESC",
      du_desc: `${dueSql("s")} DESC, s.sold_at DESC`,
      montant_asc: "s.total_ttc ASC, s.id ASC",
      montant_desc: "s.total_ttc DESC, s.id DESC",
      recent: "s.sold_at DESC, s.id DESC",
    };
    const orderBy = ORDER[data.sort ?? ""] ?? ORDER.recent;
    const q = (data.q ?? "").trim().toLowerCase();
    const like = q ? `%${q}%` : null;
    const where = `WHERE (? IS NULL OR s.sold_at >= ?) AND (? IS NULL OR s.sold_at <= ?) AND (? IS NULL OR s.status = ?)
       AND (? IS NULL OR lower(s.number || ' ' || COALESCE(s.customer_name, '') || ' ' || COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '') || ' ' || COALESCE(c.company, '') || ' ' || COALESCE(s.seller, '') || ' ' || COALESCE(s.invoice_no, '')) LIKE ?)`;
    const args = [data.from ?? null, data.from ?? null, data.to ?? null, data.to ?? null, data.status ?? null, data.status ?? null, like, like];
    const page = data.page ?? 1;
    const [rows, tot] = await Promise.all([
      all<{ id: number; number: string; sold_at: string; customer_name: string | null; contact_id: number | null; contact: string | null; channel: string; payment: string | null; status: string; delivery: string; total_ttc: number; discount: number | null; paid: number | null; seller: string | null; showroom: string | null; lines: number }>(
        `SELECT s.id, s.number, s.sold_at, s.customer_name, s.contact_id, s.channel, s.payment, s.status, s.delivery, s.total_ttc, s.discount, s.paid, s.showroom,
                COALESCE(NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), c.company) AS contact,
                COALESCE(s.seller, u.first_name || ' ' || u.last_name) AS seller, (SELECT SUM(qty) FROM sale_lines l WHERE l.sale_id = s.id) AS lines
         FROM sales s LEFT JOIN contacts c ON c.id = s.contact_id LEFT JOIN users u ON u.id = s.user_id
         ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
        ...args, PAGE, (page - 1) * PAGE,
      ),
      first<{ n: number; count: number | null; ttc: number | null; due: number | null }>(
        `SELECT COUNT(*) AS n, SUM(CASE WHEN s.status NOT IN ('annulee','transfert') THEN 1 ELSE 0 END) AS count, SUM(CASE WHEN s.status NOT IN ('annulee','transfert') THEN s.total_ttc ELSE 0 END) AS ttc,
                SUM(${dueSql("s")}) AS due
         FROM sales s LEFT JOIN contacts c ON c.id = s.contact_id ${where}`,
        ...args,
      ),
    ]);
    return {
      page,
      pages: Math.max(1, Math.ceil((tot?.n ?? 0) / PAGE)),
      rows,
      totals: { count: tot?.count ?? 0, due: tot?.due ?? 0, ttc: tot?.ttc ?? 0 },
    };
  });

export const saleFn = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.number().int().min(0) }))
  .handler(async ({ data }) => {
    const me = await requireStaff("commandes");
    const team = await all<{ id: number; name: string }>("SELECT id, first_name || ' ' || last_name AS name FROM users WHERE role IN ('admin','vendeur') AND status = 'active' ORDER BY first_name");
    if (!data.id) return { costs: seesCosts(me.role), lines: [], me: me.id, sale: null, team };
    const sale = await first<{ id: number; number: string; sold_at: string; contact_id: number | null; customer_name: string | null; channel: string; payment: string | null; status: string; delivery: string; delivery_date: string | null; delivery_address: string | null; discount: number | null; total_ttc: number; paid: number | null; notes: string | null; user_id: number | null; source: string | null; contact: string | null; contact_phone: string | null }>(
      `SELECT s.*, COALESCE(NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), c.company) AS contact, c.phone AS contact_phone
       FROM sales s LEFT JOIN contacts c ON c.id = s.contact_id WHERE s.id = ?`,
      data.id,
    );
    if (!sale) throw new ProError("Vente introuvable.", "notfound");
    const lines = await all<{ id: number; item_id: number | null; product_id: number | null; ref: string | null; label: string; brand: string | null; qty: number; unit_price: number; unit_cost: number | null }>(
      "SELECT id, item_id, product_id, ref, label, brand, qty, unit_price, unit_cost FROM sale_lines WHERE sale_id = ? ORDER BY id",
      data.id,
    );
    const costs = seesCosts(me.role);
    return { costs, lines: lines.map((l) => ({ ...l, unit_cost: costs ? l.unit_cost : null })), me: me.id, sale, team };
  });

export const saveSaleFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      channel: z.enum(keysOf(SALE_CHANNELS)),
      contact_id: z.number().int().positive().nullable().optional(),
      customer_name: z.string().max(160).optional(),
      delivery: z.enum(keysOf(DELIVERY)),
      delivery_address: z.string().max(300).optional(),
      delivery_date: date.nullable().optional(),
      discount: z.number().min(0).max(1e9).nullable().optional(),
      id: z.number().int().min(0),
      lines: z
        .array(
          z.object({
            brand: z.string().max(80).nullable().optional(),
            item_id: z.number().int().positive().nullable().optional(),
            label: z.string().trim().min(1, "Chaque ligne doit avoir une désignation.").max(200),
            product_id: z.number().int().positive().nullable().optional(),
            qty: z.number().int().min(1).max(10000),
            ref: z.string().max(80).nullable().optional(),
            unit_price: z.number().min(0).max(1e8),
          }),
        )
        .min(1, "Ajoutez au moins un article.")
        .max(200),
      notes: z.string().max(4000).optional(),
      paid: z.number().min(0).max(1e9).nullable().optional(),
      payment: z.enum(keysOf(PAYMENTS)).nullable().optional(),
      sold_at: date,
      status: z.enum(keysOf(SALE_STATUS)),
      user_id: z.number().int().positive().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("commandes", "edit");
    const active = data.status !== "annulee";
    let saleId = data.id;
    let number: string;
    const head = [
      data.sold_at, data.contact_id ?? null, clean(data.customer_name, 160), data.channel, data.payment ?? null, data.status, data.delivery,
      data.delivery_date ?? null, clean(data.delivery_address, 300), data.discount ?? null, data.paid ?? null, clean(data.notes, 4000), data.user_id ?? me.id,
    ] as const;
    type Snap = { number: string; status: string; paid: number | null; total_ttc: number; discount: number | null; payment: string | null; sold_at: string; customer_name: string | null; contact_id: number | null; user_id: number | null; lines: number | null };
    const snap = (id: number) =>
      first<Snap>(
        `SELECT number, status, paid, total_ttc, discount, payment, sold_at, customer_name, contact_id, user_id,
                (SELECT COALESCE(SUM(qty), 0) FROM sale_lines WHERE sale_id = sales.id) AS lines FROM sales WHERE id = ?`,
        id,
      );
    let old: Snap | null = null;
    if (saleId) {
      const cur = await snap(saleId);
      if (!cur) throw new ProError("Vente introuvable.", "notfound");
      old = cur;
      number = cur.number;
    } else {
      number = await nextNumber("VT");
      const r = await run("INSERT INTO sales (number, sold_at, total_ttc) VALUES (?, ?, 0)", number, data.sold_at);
      saleId = r.id;
    }
    const gross = await writeSale(saleId, number, data.lines, active, me.id);
    const total = Math.max(0, Math.round((gross - (data.discount ?? 0)) * 100) / 100);
    await run(
      `UPDATE sales SET status_locked = 1, sold_at = ?, contact_id = ?, customer_name = ?, channel = ?, payment = ?, status = ?, delivery = ?, delivery_date = ?, delivery_address = ?,
       discount = ?, paid = ?, notes = ?, user_id = ?, total_ttc = ?, updated_at = datetime('now') WHERE id = ?`,
      ...head,
      total,
      saleId,
    );
    if (data.contact_id && active) await run("UPDATE contacts SET status = 'client', updated_at = datetime('now') WHERE id = ? AND status = 'prospect'", data.contact_id);
    // Before → after of what changed, so every correction can be traced back to who made it.
    let detail = `${number} : ${total.toFixed(2)} MAD`;
    if (old) {
      const now = await snap(saleId);
      const label: Record<string, string> = { contact_id: "client", customer_name: "nom client", discount: "remise", lines: "pièces", paid: "payé", payment: "paiement", sold_at: "date", status: "statut", total_ttc: "total", user_id: "vendeur" };
      const changes = now
        ? (Object.keys(label) as (keyof Snap)[]).filter((k) => String(old?.[k] ?? "") !== String(now[k] ?? "")).map((k) => `${label[k]} ${old?.[k] ?? "—"} → ${now[k] ?? "—"}`)
        : [];
      detail = `${number} : ${changes.length ? changes.join(" ; ") : "aucun changement de montant ou de statut"}`;
    }
    await audit(me, "commandes", data.id ? "Vente modifiée" : "Vente enregistrée", detail);
    return { id: saleId, number };
  });

export const deliveriesFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("commandes");
  const [sales, orders] = await Promise.all([
    all<{ id: number; number: string; sold_at: string; delivery: string; delivery_date: string | null; delivery_address: string | null; customer_name: string | null; contact: string | null; phone: string | null; total_ttc: number }>(
      `SELECT s.id, s.number, s.sold_at, s.delivery, s.delivery_date, s.delivery_address, s.customer_name, s.total_ttc, c.phone,
              COALESCE(NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), c.company) AS contact
       FROM sales s LEFT JOIN contacts c ON c.id = s.contact_id
       WHERE s.status NOT IN ('annulee','transfert') AND s.delivery IN ('a_livrer','a_poser') ORDER BY COALESCE(s.delivery_date, s.sold_at)`,
    ),
    all<{ id: number; number: string; status: string; eta: string | null; company: string; delivery_address: string | null; total_ht: number | null }>(
      `SELECT o.id, o.number, o.status, o.eta, c.name AS company, o.delivery_address, o.total_ht FROM orders o JOIN companies c ON c.id = o.company_id
       WHERE o.status NOT IN ('livree','annulee') ORDER BY COALESCE(o.eta, o.created_at)`,
    ),
  ]);
  return { orders, sales };
});

export const markDeliveredFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("commandes", "edit");
    await run("UPDATE sales SET delivery = 'livree', delivery_date = COALESCE(delivery_date, date('now')), updated_at = datetime('now') WHERE id = ?", data.id);
    await audit(me, "commandes", "Vente livrée", `#${data.id}`);
    return { ok: true };
  });

export const contactSearchFn = createServerFn({ method: "GET" })
  .validator(z.object({ q: z.string().max(80) }))
  .handler(async ({ data }) => {
    await requireStaff("crm");
    const words = normText(data.q).split(/\s+/).filter(Boolean).slice(0, 4);
    if (!words.length) return [];
    const cond = words.map(() => "lower(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '') || ' ' || COALESCE(company, '') || ' ' || COALESCE(phone, '')) LIKE ?").join(" AND ");
    return all<{ id: number; first_name: string | null; last_name: string | null; company: string | null; phone: string | null; city: string | null }>(
      `SELECT id, first_name, last_name, company, phone, city FROM contacts WHERE merged_into IS NULL AND (${cond}) ORDER BY updated_at DESC LIMIT 12`,
      ...words.map((w) => `%${w}%`),
    );
  });
