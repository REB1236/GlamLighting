import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { products } from "../catalog.server";
import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, first, nextNumber, run } from "../pro/db.server";
import { CONTACT_KINDS, CONTACT_SOURCES, EXPENSE_CATEGORIES } from "./options";
import { writeSale } from "./sales.server";
import { itemByRef, itemForProduct, moveStock, priceNumber } from "./stock.server";

/** Rows arrive already mapped to our field names by the import screen; values are text as read from the file. */
const rowsShape = z.array(z.record(z.string(), z.string().max(2000))).max(2000);

function num(v: string | undefined) {
  if (v == null) return null;
  const t = v.replace(/\s| |MAD|DH|dhs?|€/gi, "");
  if (!t) return null;
  // 1.234,56 or 1,234.56 or 1234,56
  const normalized = /,\d{1,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function day(v: string | undefined) {
  if (!v) return null;
  const t = v.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  // Excel serial date
  if (/^\d{5}(\.\d+)?$/.test(t)) {
    const d = new Date(Math.round((Number(t) - 25569) * 864e5));
    return d.toISOString().slice(0, 10);
  }
  return null;
}

function pick<T extends Record<string, string>>(table: T, v: string | undefined, fallback: keyof T & string) {
  if (!v) return fallback;
  const n = v.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  for (const [k, label] of Object.entries(table)) {
    const l = label.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (n === k || n === l || l.startsWith(n) || n.startsWith(k)) return k as keyof T & string;
  }
  return fallback;
}

const refIndex = () => new Map(products.map((p) => [p.ref.trim().toLowerCase(), p]));

export const importFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      mode: z.enum(["replace", "add"]).optional(),
      rows: rowsShape,
      touchStock: z.boolean().optional(),
      type: z.enum(["stock", "ventes", "contacts", "fournisseurs", "depenses"]),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const area = data.type === "ventes" ? "commandes" : data.type === "contacts" ? "crm" : data.type === "depenses" ? "finance" : "stocks";
    const me = await requireStaff(area, "edit");
    const errors: { row: number; message: string }[] = [];
    let created = 0;
    let updated = 0;

    if (data.type === "stock") {
      const byRef = refIndex();
      for (const [i, r] of data.rows.entries()) {
        const ref = r.ref?.trim();
        const label = r.label?.trim();
        if (!ref && !label) continue;
        const qty = num(r.qty);
        const product = ref ? byRef.get(ref.toLowerCase()) : undefined;
        let itemId = ref ? await itemByRef(ref) : null;
        if (!itemId && product) itemId = await itemForProduct(product.id);
        const cost = num(r.unit_cost);
        const price = num(r.sale_price);
        const min = num(r.min_qty);
        if (!itemId) {
          if (!label) {
            errors.push({ message: `Référence ${ref} inconnue et sans désignation.`, row: i + 2 });
            continue;
          }
          const c = await run(
            "INSERT INTO stock_items (ref, label, brand, location, qty, min_qty, unit_cost, sale_price) VALUES (?, ?, ?, ?, 0, ?, ?, ?)",
            ref || null, label, r.brand?.trim() || null, r.location?.trim() || null, min != null ? Math.round(min) : null, cost, price,
          );
          itemId = c.id;
          created++;
        } else {
          await run(
            `UPDATE stock_items SET unit_cost = COALESCE(?, unit_cost), sale_price = COALESCE(?, sale_price), min_qty = COALESCE(?, min_qty),
             location = COALESCE(?, location), brand = COALESCE(brand, ?), updated_at = datetime('now') WHERE id = ?`,
            cost, price, min != null ? Math.round(min) : null, r.location?.trim() || null, r.brand?.trim() || null, itemId,
          );
          updated++;
        }
        if (qty != null) {
          await moveStock(itemId, Math.round(qty), data.mode === "add" ? "entree" : "inventaire", {
            absolute: data.mode !== "add",
            note: "Import Excel",
            unitCost: cost,
            userId: me.id,
          });
        }
      }
    }

    if (data.type === "ventes") {
      const byRef = refIndex();
      // One sale per ticket number, or per date + customer when there is no number.
      const groups = new Map<string, { rows: { r: Record<string, string>; i: number }[]; date: string }>();
      for (const [i, r] of data.rows.entries()) {
        const d = day(r.sold_at);
        if (!d) {
          if (Object.values(r).some((v) => v.trim())) errors.push({ message: "Date manquante ou illisible.", row: i + 2 });
          continue;
        }
        const key = r.number?.trim() ? `n:${r.number.trim()}` : `d:${d}:${(r.customer_name ?? "").trim().toLowerCase()}`;
        const g = groups.get(key) ?? { date: d, rows: [] };
        g.rows.push({ i, r });
        groups.set(key, g);
      }
      for (const g of groups.values()) {
        const lines = [];
        for (const { r, i } of g.rows) {
          const ref = r.ref?.trim();
          const product = ref ? byRef.get(ref.toLowerCase()) : undefined;
          const qty = Math.max(1, Math.round(num(r.qty) ?? 1));
          let unit = num(r.unit_price);
          const lineTotal = num(r.line_total);
          if (unit == null && lineTotal != null) unit = lineTotal / qty;
          if (unit == null) unit = priceNumber(product?.price) ?? null;
          if (unit == null) {
            errors.push({ message: "Prix manquant.", row: i + 2 });
            continue;
          }
          const itemId = ref ? await itemByRef(ref) : null;
          lines.push({
            brand: r.brand?.trim() || product?.brand || null,
            item_id: itemId,
            label: r.label?.trim() || product?.name || ref || "Article",
            product_id: product?.id ?? null,
            qty,
            ref: ref || null,
            unit_price: Math.round(unit * 100) / 100,
          });
        }
        if (!lines.length) continue;
        const first0 = g.rows[0].r;
        const number = await nextNumber("VT");
        const s = await run(
          "INSERT INTO sales (number, sold_at, customer_name, channel, payment, status, delivery, notes, user_id, source, total_ttc) VALUES (?, ?, ?, 'showroom', ?, 'payee', 'emportee', ?, ?, 'import', 0)",
          number,
          g.date,
          first0.customer_name?.trim() || null,
          first0.payment ? (pick({ carte: "carte", cheque: "cheque", especes: "especes", virement: "virement" }, first0.payment, "especes") as string) : null,
          first0.number?.trim() ? `Ticket ${first0.number.trim()} (import)` : "Import Excel",
          me.id,
        );
        const total = await writeSale(s.id, number, lines, true, me.id, { touchStock: Boolean(data.touchStock) });
        await run("UPDATE sales SET total_ttc = ? WHERE id = ?", total, s.id);
        created++;
      }
    }

    if (data.type === "contacts") {
      for (const [i, r] of data.rows.entries()) {
        const fn = r.first_name?.trim() || null;
        const ln = r.last_name?.trim() || null;
        const co = r.company?.trim() || null;
        if (!fn && !ln && !co) continue;
        const email = r.email?.trim().toLowerCase() || null;
        const phone = r.phone?.trim() || null;
        const dup = email || phone ? await first<{ id: number }>("SELECT COALESCE(merged_into, id) AS id FROM contacts WHERE (? IS NOT NULL AND email = ?) OR (? IS NOT NULL AND phone = ?) LIMIT 1", email, email, phone, phone) : null;
        if (dup) {
          await run(
            "UPDATE contacts SET first_name = COALESCE(first_name, ?), last_name = COALESCE(last_name, ?), company = COALESCE(company, ?), city = COALESCE(city, ?), updated_at = datetime('now') WHERE id = ?",
            fn, ln, co, r.city?.trim() || null, dup.id,
          );
          updated++;
          continue;
        }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push({ message: "E-mail ignoré (invalide).", row: i + 2 });
        await run(
          "INSERT INTO contacts (kind, first_name, last_name, company, email, phone, city, source, status, owner_id, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          pick(CONTACT_KINDS, r.kind, "particulier"),
          fn, ln, co,
          email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null,
          phone, r.city?.trim() || null,
          r.source ? pick(CONTACT_SOURCES, r.source, "autre") : null,
          r.status && /client/i.test(r.status) ? "client" : "prospect",
          me.id,
          r.notes?.trim() || null,
        );
        created++;
      }
    }

    if (data.type === "fournisseurs") {
      for (const r of data.rows) {
        const name = r.name?.trim();
        if (!name) continue;
        const dup = await first<{ id: number }>("SELECT id FROM suppliers WHERE lower(name) = ?", name.toLowerCase());
        if (dup) {
          updated++;
          continue;
        }
        await run(
          "INSERT INTO suppliers (name, brands, contact_name, email, phone, country, currency, payment_terms, lead_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          name, r.brands?.trim() || null, r.contact_name?.trim() || null, r.email?.trim() || null, r.phone?.trim() || null, r.country?.trim() || null,
          /^[A-Za-z]{3}$/.test(r.currency?.trim() ?? "") ? r.currency.trim().toUpperCase() : "MAD",
          r.payment_terms?.trim() || null, r.lead_time?.trim() || null,
        );
        created++;
      }
    }

    if (data.type === "depenses") {
      for (const [i, r] of data.rows.entries()) {
        const d = day(r.spent_at);
        const amount = num(r.amount);
        if (!d && amount == null) continue;
        if (!d || amount == null) {
          errors.push({ message: !d ? "Date illisible." : "Montant illisible.", row: i + 2 });
          continue;
        }
        await run(
          "INSERT INTO expenses (spent_at, category, label, amount, notes, user_id) VALUES (?, ?, ?, ?, ?, ?)",
          d, pick(EXPENSE_CATEGORIES, r.category, "autre"), r.label?.trim() || r.category?.trim() || "Dépense", Math.abs(amount), r.notes?.trim() || null, me.id,
        );
        created++;
      }
    }

    await audit(me, area, `Import Excel : ${data.type}`, `${created} créé(s), ${updated} mis à jour, ${errors.length} erreur(s)`);
    return { created, errors: errors.slice(0, 100), updated };
  });

/** The stock lines as a table, for export to Excel. */
export const exportFn = createServerFn({ method: "GET" })
  .validator(z.object({ type: z.enum(["stock", "ventes", "contacts", "depenses", "achats"]) }))
  .handler(async ({ data }) => {
    const area = data.type === "ventes" ? "commandes" : data.type === "contacts" ? "crm" : data.type === "depenses" ? "finance" : "stocks";
    const me = await requireStaff(area);
    const costs = me.role === "admin" || me.role === "direction";
    if (data.type === "stock")
      return all<Record<string, string | number | null>>(
        `SELECT ref AS "Référence", label AS "Désignation", brand AS "Marque", location AS "Emplacement", qty AS "Quantité", min_qty AS "Seuil d'alerte",
         ${costs ? `unit_cost AS "Prix d'achat unitaire",` : ""} sale_price AS "Prix de vente TTC" FROM stock_items ORDER BY label`,
      );
    if (data.type === "ventes")
      return all<Record<string, string | number | null>>(
        `SELECT s.number AS "N° vente", s.sold_at AS "Date", COALESCE(s.customer_name, c.company, c.first_name || ' ' || c.last_name) AS "Client",
         l.ref AS "Référence", l.label AS "Désignation", l.brand AS "Marque", l.qty AS "Quantité", l.unit_price AS "Prix unitaire TTC",
         l.qty * l.unit_price AS "Total ligne TTC", ${costs ? `l.unit_cost AS "Coût unitaire",` : ""} s.payment AS "Paiement", s.status AS "Statut"
         FROM sale_lines l JOIN sales s ON s.id = l.sale_id LEFT JOIN contacts c ON c.id = s.contact_id ORDER BY s.sold_at DESC, s.id DESC`,
      );
    if (data.type === "contacts")
      return all<Record<string, string | number | null>>(
        `SELECT first_name AS "Prénom", last_name AS "Nom", company AS "Société", kind AS "Type", email AS "E-mail", phone AS "Téléphone", city AS "Ville",
         source AS "Source", status AS "Statut", notes AS "Notes", created_at AS "Créé le" FROM contacts WHERE merged_into IS NULL ORDER BY id`,
      );
    if (data.type === "achats")
      return costs
        ? all<Record<string, string | number | null>>(
            `SELECT p.number AS "N° achat", s.name AS "Fournisseur", p.status AS "Statut", p.ordered_at AS "Commandé le", p.received_at AS "Reçu le",
             l.ref AS "Référence", l.label AS "Désignation", l.qty AS "Quantité", l.qty_received AS "Reçu", l.unit_cost AS "Coût unitaire"
             FROM purchase_lines l JOIN purchases p ON p.id = l.purchase_id LEFT JOIN suppliers s ON s.id = p.supplier_id ORDER BY p.id DESC`,
          )
        : [];
    await requireStaff("finance");
    return all<Record<string, string | number | null>>(
      `SELECT spent_at AS "Date", category AS "Catégorie", label AS "Libellé", amount AS "Montant", notes AS "Notes" FROM expenses ORDER BY spent_at DESC`,
    );
  });
