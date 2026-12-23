import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, batch, first } from "../pro/db.server";
import { companySettings } from "./settings.server";
import { isPlaceholderEmail } from "./placeholder-email";

// Long texts from the old software are cut rather than refused: one long cell must not stop an import.
const str = (max = 200) => z.string().transform((v) => v.slice(0, max)).nullish();
const num = z.number().finite().nullish();

const orderIn = z.object({
  ext: z.string().min(1).max(40),
  date: z.string().transform((v) => v.slice(0, 40)),
  status: str(80),
  showroom: str(80),
  seller: str(120),
  client: str(200),
  client_id: str(40),
  pay: str(60),
  inv: str(60),
  avoir: num,
  disc: num,
  lines: z.array(z.object({ ref: str(80), label: str(300), brand: str(80), qty: num, pv: num, pa: num, init: num, tot: num })).max(3000),
});
const contactIn = z.object({
  ext: z.string().min(1).max(40),
  first: str(120),
  last: str(120),
  email: str(200),
  ice: str(40),
  phone: str(40),
  mobile: str(40),
  type: str(40),
  cat: str(40),
  src: str(120),
  presc: str(80),
  showroom: str(80),
});
const payIn = z.object({ ext: z.string().min(1).max(40), paid: z.number().finite().min(0), avoir: z.number().finite().min(0) });
const priceIn = z.object({ pid: z.string().min(1).max(40), ref: str(80), name: str(300), brand: str(80), pv_ht: num, pa_ht: num, pv: num, pa: num, net: str(20), rem: num });

const importIn = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("ventes"), rows: z.array(orderIn).max(400) }),
  z.object({ kind: z.literal("clients"), rows: z.array(contactIn).max(1500) }),
  z.object({ kind: z.literal("tarifs"), rows: z.array(priceIn).max(1500) }),
  z.object({ kind: z.literal("paiements"), rows: z.array(payIn).max(1500) }),
]);

type Stmt = { sql: string; args: (string | number | null)[] };

const r2 = (n: number) => Math.round(n * 100) / 100;
const low = (v: string | null | undefined) => (v ?? "").toLowerCase();

/** Status of the former software → status of a sale here. null: a quote, not a sale. */
/** Client accounts of the former software that belong to the group (Bena Home, holding ATL20): their "sales" are internal operations. */
export const INTERNAL_CLIENTS = new Set(["102828", "130002"]);

export function saleStatus(erp: string | null | undefined): "payee" | "a_payer" | "acompte" | "annulee" | null {
  const t = low(erp);
  if (t.includes("devis")) return null;
  if (t.includes("rembours") || t.includes("annul")) return "annulee";
  if (t.includes("non pay") || t.includes("paiement à la livraison")) return "a_payer";
  if (t.includes("reservation") || t.includes("réservation") || t.includes("fournisseur") || t.includes("partielle")) return "acompte";
  return "payee";
}

function payment(p: string | null | undefined) {
  const t = low(p);
  if (t.includes("chèque") || t.includes("cheque")) return "cheque";
  if (t.includes("espèce") || t.includes("espece")) return "especes";
  if (t.includes("cmi") || t.includes("carte")) return "carte";
  if (t.includes("virement") || t.includes("transfert")) return "virement";
  if (t.includes("livraison")) return "credit";
  return null;
}

function isoDay(v: string) {
  const a = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (a) return `${a[1]}-${a[2]}-${a[3]}`;
  const b = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (b) return `${b[3]}-${b[2].padStart(2, "0")}-${b[1].padStart(2, "0")}`;
  return null;
}

function contactKind(c: { cat?: string | null; presc?: string | null }) {
  const p = low(c.presc);
  if (p.includes("architecte")) return "architecte";
  if (p.includes("décorateur") || p.includes("decorateur") || p.includes("designer")) return "decorateur";
  if (p.includes("promoteur")) return "promoteur";
  if (low(c.cat).startsWith("pro")) return "entreprise";
  return "particulier";
}

function contactSource(s: string | null | undefined) {
  const t = low(s);
  if (!t) return null;
  if (t.includes("passage") || t.includes("showroom")) return "showroom";
  if (t.includes("luminaire.ma") || t.includes("site")) return "site";
  if (t.includes("instagram")) return "instagram";
  if (t.includes("facebook")) return "facebook";
  if (t.includes("connaissance") || t.includes("recommand")) return "recommandation";
  return "autre";
}

async function inChunks(stmts: Stmt[], size = 400) {
  for (let i = 0; i < stmts.length; i += size) await batch(stmts.slice(i, i + size));
}

async function existing(table: "sales" | "contacts" | "price_list", ids: string[]) {
  if (!ids.length) return new Set<string>();
  const rows = await all<{ ext_id: string }>(`SELECT ext_id FROM ${table} WHERE ext_id IN (${ids.map(() => "?").join(",")})`, ...ids);
  return new Set(rows.map((r) => r.ext_id));
}

/** One batch of rows read from an export of the former software. Re-importing the same file updates, never duplicates. */
export const erpImportFn = createServerFn({ method: "POST" })
  .validator(importIn)
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireStaff("settings", "edit");
    const stmts: Stmt[] = [];
    let created = 0;
    let updated = 0;
    let skipped = 0;
    const errors: { row: number; message: string }[] = [];

    if (data.kind === "ventes") {
      const vat = (await companySettings()).vat || 20;
      const known = await existing("sales", data.rows.map((o) => o.ext));
      data.rows.forEach((o, i) => {
        const st0 = saleStatus(o.status);
        const st = st0 && o.client_id && INTERNAL_CLIENTS.has(o.client_id) ? "transfert" : st0;
        if (!st) {
          skipped++;
          return;
        }
        const day = isoDay(o.date);
        if (!day) {
          errors.push({ message: `Commande ${o.ext} : date illisible`, row: i + 1 });
          return;
        }
        const lines = o.lines.filter((l) => (l.qty ?? 0) !== 0 || (l.tot ?? 0) !== 0);
        const gross = lines.reduce((a, l) => a + (l.tot ?? (l.pv ?? 0) * (l.qty ?? 0)), 0);
        const disc = o.disc && o.disc > 0 ? r2(o.disc) : null;
        const total = r2(Math.max(0, gross - (disc ?? 0)));
        const paid = st === "payee" ? total : st === "acompte" || st === "transfert" ? null : 0;
        if (known.has(o.ext)) updated++;
        else created++;
        stmts.push({
          args: [`CMD-${o.ext}`, day, o.client ?? null, o.client_id ?? null, payment(o.pay), st, disc, total, paid, o.ext, o.showroom ?? null, o.seller ?? null, o.status ?? null, o.inv ?? null, o.avoir ?? null, o.client_id ?? null],
          sql: `INSERT INTO sales (number, sold_at, customer_name, client_ext, channel, payment, status, delivery, discount, total_ttc, paid, source, ext_id, showroom, seller, erp_status, invoice_no, credit_ttc, contact_id)
                VALUES (?, ?, ?, ?, 'showroom', ?, ?, 'livree', ?, ?, ?, 'erp', ?, ?, ?, ?, ?, ?, (SELECT COALESCE(merged_into, id) FROM contacts WHERE ext_id = ?))
                ON CONFLICT(ext_id) DO UPDATE SET sold_at = excluded.sold_at, customer_name = excluded.customer_name, client_ext = excluded.client_ext,
                  payment = CASE WHEN sales.status_locked = 1 THEN sales.payment ELSE excluded.payment END, status = CASE WHEN sales.status = 'transfert' OR sales.status_locked = 1 OR sales.pay_synced = 1 THEN sales.status ELSE excluded.status END, discount = excluded.discount, total_ttc = excluded.total_ttc, paid = CASE WHEN sales.status = 'transfert' OR sales.status_locked = 1 OR sales.pay_synced = 1 THEN sales.paid ELSE excluded.paid END,
                  showroom = excluded.showroom, seller = excluded.seller, erp_status = excluded.erp_status, invoice_no = excluded.invoice_no,
                  credit_ttc = CASE WHEN sales.pay_synced = 1 THEN sales.credit_ttc ELSE excluded.credit_ttc END, contact_id = COALESCE(excluded.contact_id, sales.contact_id), updated_at = datetime('now')`,
        });
        stmts.push({ args: [o.ext], sql: "DELETE FROM sale_lines WHERE sale_id = (SELECT id FROM sales WHERE ext_id = ?)" });
        for (const l of lines) {
          const qty = Math.round(l.qty ?? 0);
          const unit = l.pv ?? (qty ? (l.tot ?? 0) / qty : 0);
          stmts.push({
            args: [o.ext, l.ref ?? null, (l.label ?? l.ref ?? "Article").slice(0, 200), l.brand ?? null, qty, r2(unit), l.pa != null ? r2(l.pa / (1 + vat / 100)) : null, l.init ?? null],
            sql: "INSERT INTO sale_lines (sale_id, ref, label, brand, qty, unit_price, unit_cost, list_price) VALUES ((SELECT id FROM sales WHERE ext_id = ?), ?, ?, ?, ?, ?, ?, ?)",
          });
        }
      });
    }

    if (data.kind === "clients") {
      const known = await existing("contacts", data.rows.map((c) => c.ext));
      for (const c of data.rows) {
        if (known.has(c.ext)) updated++;
        else created++;
        const status = low(c.type) === "client" ? "client" : "prospect";
        const tags = ["erp", c.presc].filter(Boolean).join(", ");
        stmts.push({
          args: [c.ext, contactKind(c), c.first ?? null, c.last ?? null, c.email && !isPlaceholderEmail(c.email) ? c.email.toLowerCase() : null, c.phone ?? null, c.mobile ?? null, c.ice ?? null, contactSource(c.src), status, c.showroom ?? null, tags],
          sql: `INSERT INTO contacts (ext_id, kind, first_name, last_name, email, phone, mobile, ice, source, status, showroom, tags)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(ext_id) DO UPDATE SET
                  kind = CASE WHEN contacts.kind = 'particulier' THEN excluded.kind ELSE contacts.kind END,
                  first_name = COALESCE(excluded.first_name, contacts.first_name), last_name = COALESCE(excluded.last_name, contacts.last_name),
                  email = COALESCE(excluded.email, contacts.email), phone = COALESCE(excluded.phone, contacts.phone),
                  mobile = COALESCE(excluded.mobile, contacts.mobile), ice = COALESCE(excluded.ice, contacts.ice), source = COALESCE(excluded.source, contacts.source),
                  status = CASE WHEN contacts.status = 'client' THEN 'client' ELSE excluded.status END, showroom = excluded.showroom, updated_at = datetime('now')`,
        });
      }
    }

    if (data.kind === "tarifs") {
      const known = await existing("price_list", data.rows.map((p) => p.pid));
      for (const p of data.rows) {
        if (known.has(p.pid)) updated++;
        else created++;
        stmts.push({
          args: [p.pid, p.ref ?? null, p.name ?? null, p.brand ?? null, p.pv_ht ?? null, p.pa_ht ?? null, p.pv ?? null, p.pa ?? null, p.net ?? null, p.rem ?? null],
          sql: `INSERT INTO price_list (ext_id, ref, name, brand, sale_ht, cost_ht, sale_ttc, cost_ttc, network, discount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(ext_id) DO UPDATE SET ref = excluded.ref, name = excluded.name, brand = excluded.brand, sale_ht = excluded.sale_ht, cost_ht = excluded.cost_ht,
                  sale_ttc = excluded.sale_ttc, cost_ttc = excluded.cost_ttc, network = excluded.network, discount = excluded.discount, updated_at = datetime('now')`,
        });
      }
    }

    if (data.kind === "paiements") {
      // Paid amount and credit notes of each order, as recorded by the former software. Credit notes are exported
      // without tax there, hence the 20 %. A sale corrected by hand, a transfer or a cancelled sale is left as it is.
      const known = await existing("sales", data.rows.map((r) => r.ext));
      for (const r of data.rows) {
        if (!known.has(r.ext)) {
          skipped++;
          continue;
        }
        updated++;
        const credit = r2(r.avoir * 1.2);
        stmts.push({
          args: [r2(r.paid), credit, r2(r.paid), credit, r.ext],
          sql: `UPDATE sales SET paid = ?, credit_ttc = MIN(total_ttc, ?), pay_synced = 1,
                  status = CASE WHEN total_ttc - ? - MIN(total_ttc, ?) <= 1 THEN 'payee'
                                WHEN lower(COALESCE(erp_status, '')) LIKE '%reserv%' OR lower(COALESCE(erp_status, '')) LIKE '%fournisseur%' OR lower(COALESCE(erp_status, '')) LIKE '%partielle%' THEN 'acompte'
                                ELSE 'a_payer' END,
                  updated_at = datetime('now')
                WHERE ext_id = ? AND status NOT IN ('transfert', 'annulee') AND status_locked = 0`,
        });
      }
    }

    await inChunks(stmts);
    return { created, errors, skipped, updated };
  });

/** After the batches of a file: links sales to their clients and records the import. */
export const erpFinalizeFn = createServerFn({ method: "POST" })
  .validator(z.object({ kind: z.enum(["ventes", "clients", "tarifs", "paiements"]), file: z.string().max(200), rows: z.number().int().min(0), created: z.number().int().min(0), updated: z.number().int().min(0), skipped: z.number().int().min(0) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("settings", "edit");
    await batch([
      { args: [], sql: "UPDATE sales SET contact_id = (SELECT COALESCE(c.merged_into, c.id) FROM contacts c WHERE c.ext_id = sales.client_ext) WHERE contact_id IS NULL AND client_ext IS NOT NULL" },
      { args: [], sql: "UPDATE contacts SET status = 'client' WHERE status != 'client' AND id IN (SELECT contact_id FROM sales WHERE status NOT IN ('annulee','transfert') AND contact_id IS NOT NULL)" },
      { args: [data.kind, data.file, data.rows, data.created, data.updated, data.skipped, me.id], sql: "INSERT INTO erp_imports (kind, file, rows, created, updated, skipped, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)" },
    ]);
    await audit(me, "settings", "Reprise ERP", `${data.kind} : ${data.file}, ${data.created} créé(s), ${data.updated} mis à jour`);
    return { ok: true };
  });

export const erpStateFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("settings", "edit");
  const [sales, contacts, prices, history] = await Promise.all([
    first<{ n: number; first: string | null; last: string | null }>("SELECT COUNT(*) AS n, MIN(sold_at) AS first, MAX(sold_at) AS last FROM sales WHERE source = 'erp'"),
    first<{ n: number; clients: number }>("SELECT COUNT(*) AS n, SUM(CASE WHEN status = 'client' THEN 1 ELSE 0 END) AS clients FROM contacts WHERE ext_id IS NOT NULL"),
    first<{ n: number }>("SELECT COUNT(*) AS n FROM price_list"),
    all<{ id: number; kind: string; file: string | null; rows: number; created: number; updated: number; skipped: number; created_at: string; who: string | null }>(
      "SELECT i.*, u.first_name || ' ' || u.last_name AS who FROM erp_imports i LEFT JOIN users u ON u.id = i.user_id ORDER BY i.id DESC LIMIT 12",
    ),
  ]);
  return { contacts: contacts ?? { clients: 0, n: 0 }, history, prices: prices?.n ?? 0, sales: sales ?? { first: null, last: null, n: 0 } };
});
