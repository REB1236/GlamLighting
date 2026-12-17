import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { normText, productById, products } from "../catalog.server";
import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, clean, first, nextNumber, ProError, run } from "../pro/db.server";
import { seesCosts } from "../pro/perms";
import { keysOf, MOVE_KINDS, PURCHASE_STATUS } from "./options";
import { sortList } from "./sort-options";
import { itemByRef, itemForProduct, moveStock, present, priceNumber, stockValue, type StockItem } from "./stock.server";

const id = z.number().int().positive();
const money = z.number().min(0).max(1e9).nullable().optional();
const PAGE = 50;

/* ---------- inventory ---------- */

export const stockListFn = createServerFn({ method: "GET" })
  .validator(
    z.object({
      brand: z.string().max(60).optional(),
      filter: z.enum(["all", "instock", "low", "out"]).optional(),
      page: z.number().int().min(1).optional(),
      q: z.string().max(80).optional(),
      sort: z.string().max(20).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const me = await requireStaff("stocks");
    const rows = await all<StockItem>("SELECT * FROM stock_items ORDER BY label");
    const words = normText(data.q ?? "").split(/\s+/).filter(Boolean);
    const f = data.filter ?? "all";
    const hits = rows.filter((r) => {
      if (data.brand && r.brand !== data.brand) return false;
      if (f === "instock" && r.qty <= 0) return false;
      if (f === "out" && r.qty > 0) return false;
      if (f === "low" && !(r.min_qty != null && r.qty <= r.min_qty)) return false;
      if (!words.length) return true;
      const hay = normText(`${r.label} ${r.ref ?? ""} ${r.brand ?? ""} ${r.location ?? ""}`);
      return words.every((w) => hay.includes(w));
    });
    const price = (r: StockItem) => r.sale_price ?? priceNumber(r.product_id ? productById(r.product_id)?.price : null);
    const sorted =
      data.sort === "recent" ? sortList(hits, (r) => r.updated_at, -1)
      : data.sort === "qty_desc" ? sortList(hits, (r) => r.qty, -1)
      : data.sort === "qty_asc" ? sortList(hits, (r) => r.qty, 1)
      : data.sort === "prix_desc" ? sortList(hits, price, -1)
      : data.sort === "prix_asc" ? sortList(hits, price, 1)
      : hits;
    const page = data.page ?? 1;
    const brands = [...new Set(rows.map((r) => r.brand).filter((b): b is string => Boolean(b)))].sort();
    const withStock = products.filter((p) => (p.stock ?? 0) > 0).length;
    return {
      brands,
      catalogWithStock: withStock,
      costs: seesCosts(me.role),
      empty: rows.length === 0,
      page,
      pages: Math.max(1, Math.ceil(hits.length / PAGE)),
      rows: sorted.slice((page - 1) * PAGE, page * PAGE).map((r) => present(r, me.role)),
      summary: {
        low: rows.filter((r) => r.min_qty != null && r.qty <= r.min_qty).length,
        out: rows.filter((r) => r.qty <= 0).length,
        ...(seesCosts(me.role) ? await stockValue() : { items: rows.length, missingCost: 0, pieces: rows.reduce((a, r) => a + Math.max(0, r.qty), 0), value: null }),
      },
      total: hits.length,
    };
  });

/** Creates one stock line per catalogue product that had pieces in the shop when the catalogue was imported. */
export const stockFromCatalogFn = createServerFn({ method: "POST" }).handler(async () => {
  assertSameOrigin();
  const me = await requireStaff("stocks", "edit");
  let created = 0;
  for (const p of products) {
    if (!p.stock || p.stock <= 0) continue;
    if (await first("SELECT id FROM stock_items WHERE product_id = ?", p.id)) continue;
    const r = await run(
      "INSERT INTO stock_items (product_id, ref, label, brand, qty, sale_price) VALUES (?, ?, ?, ?, 0, ?)",
      p.id,
      p.ref,
      p.name,
      p.brand,
      priceNumber(p.price),
    );
    await moveStock(r.id, p.stock, "inventaire", { note: "Quantité reprise du catalogue importé", userId: me.id });
    created++;
  }
  await audit(me, "stocks", "Inventaire initialisé depuis le catalogue", `${created} article(s)`);
  return { created };
});

export const stockItemFn = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.number().int().min(0) }))
  .handler(async ({ data }) => {
    const me = await requireStaff("stocks");
    const suppliers = await all<{ id: number; name: string }>("SELECT id, name FROM suppliers WHERE active = 1 ORDER BY name");
    if (!data.id) return { costs: seesCosts(me.role), item: null, moves: [], suppliers };
    const item = await first<StockItem>("SELECT * FROM stock_items WHERE id = ?", data.id);
    if (!item) throw new ProError("Article introuvable.", "notfound");
    const moves = await all<{ id: number; delta: number; qty_after: number | null; kind: string; unit_cost: number | null; ref_type: string | null; ref_id: number | null; note: string | null; created_at: string; author: string | null }>(
      `SELECT m.id, m.delta, m.qty_after, m.kind, m.unit_cost, m.ref_type, m.ref_id, m.note, m.created_at, u.first_name || ' ' || u.last_name AS author
       FROM stock_moves m LEFT JOIN users u ON u.id = m.user_id WHERE m.item_id = ? ORDER BY m.id DESC LIMIT 200`,
      data.id,
    );
    const costs = seesCosts(me.role);
    return { costs, item: present(item, me.role), moves: moves.map((m) => ({ ...m, unit_cost: costs ? m.unit_cost : null })), suppliers };
  });

export const saveStockItemFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      brand: z.string().max(80).optional(),
      id: z.number().int().min(0),
      label: z.string().max(200).optional(),
      location: z.string().max(80).optional(),
      min_qty: z.number().int().min(0).max(1e6).nullable().optional(),
      notes: z.string().max(2000).optional(),
      product_id: z.number().int().positive().nullable().optional(),
      qty: z.number().int().min(-1e6).max(1e6).optional(),
      ref: z.string().max(80).optional(),
      sale_price: money,
      supplier_id: z.number().int().positive().nullable().optional(),
      unit_cost: money,
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("stocks", "edit");
    const p = data.product_id ? productById(data.product_id) : null;
    if (data.product_id && !p) throw new ProError("Produit introuvable dans le catalogue.");
    const label = clean(data.label, 200) ?? p?.name ?? null;
    if (!label) throw new ProError("Indiquez la désignation de l'article.");
    const ref = clean(data.ref, 80) ?? p?.ref ?? null;
    const brand = clean(data.brand, 80) ?? p?.brand ?? null;
    if (data.product_id) {
      const dup = await first<{ id: number }>("SELECT id FROM stock_items WHERE product_id = ? AND id != ?", data.product_id, data.id);
      if (dup) throw new ProError("Ce produit a déjà sa ligne de stock.");
    }
    let itemId = data.id;
    if (data.id) {
      const r = await run(
        `UPDATE stock_items SET product_id = ?, ref = ?, label = ?, brand = ?, location = ?, min_qty = ?, unit_cost = ?, sale_price = ?, supplier_id = ?, notes = ?, updated_at = datetime('now') WHERE id = ?`,
        data.product_id ?? null, ref, label, brand, clean(data.location, 80), data.min_qty ?? null, data.unit_cost ?? null, data.sale_price ?? null,
        data.supplier_id ?? null, clean(data.notes, 2000), data.id,
      );
      if (!r.changes) throw new ProError("Article introuvable.", "notfound");
    } else {
      const r = await run(
        `INSERT INTO stock_items (product_id, ref, label, brand, location, qty, min_qty, unit_cost, sale_price, supplier_id, notes) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
        data.product_id ?? null, ref, label, brand, clean(data.location, 80), data.min_qty ?? null, data.unit_cost ?? null, data.sale_price ?? null,
        data.supplier_id ?? null, clean(data.notes, 2000),
      );
      itemId = r.id;
      if (data.qty) await moveStock(itemId, data.qty, "inventaire", { note: "Quantité initiale", userId: me.id, unitCost: data.unit_cost ?? null });
    }
    await audit(me, "stocks", data.id ? "Article modifié" : "Article créé", label);
    return { id: itemId };
  });

export const stockMoveFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      count: z.boolean().optional(),
      itemId: id,
      kind: z.enum(keysOf(MOVE_KINDS)),
      note: z.string().max(500).optional(),
      qty: z.number().int().min(-1e6).max(1e6),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("stocks", "edit");
    if (!data.count && data.qty === 0) throw new ProError("Indiquez une quantité.");
    const signed = data.count ? data.qty : ["sortie", "vente"].includes(data.kind) ? -Math.abs(data.qty) : data.kind === "ajustement" ? data.qty : Math.abs(data.qty);
    const after = await moveStock(data.itemId, signed, data.count ? "inventaire" : data.kind, { absolute: data.count, note: clean(data.note, 500), userId: me.id });
    await audit(me, "stocks", data.count ? "Inventaire compté" : `Mouvement : ${MOVE_KINDS[data.kind]}`, `article #${data.itemId} → ${after}`);
    return { qty: after };
  });

export const deleteStockItemFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("stocks", "edit");
    const used = await first("SELECT id FROM sale_lines WHERE item_id = ? UNION SELECT id FROM purchase_lines WHERE item_id = ? LIMIT 1", data.id, data.id);
    if (used) throw new ProError("Cet article figure dans des ventes ou des achats : mettez plutôt sa quantité à zéro.");
    await run("DELETE FROM stock_moves WHERE item_id = ?", data.id);
    await run("DELETE FROM stock_items WHERE id = ?", data.id);
    await audit(me, "stocks", "Article supprimé", `#${data.id}`);
    return { ok: true };
  });

export const movesFn = createServerFn({ method: "GET" })
  .validator(z.object({ kind: z.string().max(20).optional(), page: z.number().int().min(1).optional() }))
  .handler(async ({ data }) => {
    const me = await requireStaff("stocks");
    const page = data.page ?? 1;
    const rows = await all<{ id: number; item_id: number; delta: number; qty_after: number | null; kind: string; unit_cost: number | null; note: string | null; ref_type: string | null; ref_id: number | null; created_at: string; label: string; ref: string | null; author: string | null }>(
      `SELECT m.id, m.item_id, m.delta, m.qty_after, m.kind, m.unit_cost, m.note, m.ref_type, m.ref_id, m.created_at, i.label, i.ref, u.first_name || ' ' || u.last_name AS author
       FROM stock_moves m JOIN stock_items i ON i.id = m.item_id LEFT JOIN users u ON u.id = m.user_id
       WHERE (? IS NULL OR m.kind = ?) ORDER BY m.id DESC LIMIT 101 OFFSET ?`,
      data.kind ?? null,
      data.kind ?? null,
      (page - 1) * 100,
    );
    const costs = seesCosts(me.role);
    return { more: rows.length > 100, page, rows: rows.slice(0, 100).map((r) => ({ ...r, unit_cost: costs ? r.unit_cost : null })) };
  });

/** Catalogue and stock search used when adding a line to a sale or a purchase. */
export const findArticleFn = createServerFn({ method: "GET" })
  .validator(z.object({ q: z.string().max(80) }))
  .handler(async ({ data }) => {
    const me = await requireStaff("stocks");
    const words = normText(data.q).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const items = await all<StockItem>("SELECT * FROM stock_items");
    const byProduct = new Map(items.filter((i) => i.product_id).map((i) => [i.product_id as number, i]));
    const out: { key: string; item_id: number | null; product_id: number | null; label: string; ref: string | null; brand: string | null; qty: number | null; price: number | null; cost: number | null; img: string | null }[] = [];
    for (const i of items) {
      if (i.product_id) continue;
      const hay = normText(`${i.label} ${i.ref ?? ""} ${i.brand ?? ""}`);
      if (words.every((w) => hay.includes(w)))
        out.push({ brand: i.brand, cost: seesCosts(me.role) ? i.unit_cost : null, img: null, item_id: i.id, key: `i${i.id}`, label: i.label, price: i.sale_price, product_id: null, qty: i.qty, ref: i.ref });
    }
    for (const p of products) {
      const hay = normText(`${p.name} ${p.ref} ${p.brand} ${p.collection ?? ""} ${p.id}`);
      if (!words.every((w) => hay.includes(w))) continue;
      const i = byProduct.get(p.id);
      out.push({
        brand: p.brand,
        cost: i && seesCosts(me.role) ? i.unit_cost : null,
        img: p.images[p.cardImg ?? 0]?.s ?? null,
        item_id: i?.id ?? null,
        key: `p${p.id}`,
        label: p.name,
        price: i?.sale_price ?? priceNumber(p.price),
        product_id: p.id,
        qty: i ? i.qty : null,
        ref: p.ref,
      });
      if (out.length >= 30) break;
    }
    return out.slice(0, 30);
  });

/* ---------- suppliers ---------- */

export const suppliersFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("stocks");
  return all<{ id: number; name: string; brands: string | null; contact_name: string | null; email: string | null; phone: string | null; country: string | null; currency: string; payment_terms: string | null; lead_time: string | null; notes: string | null; active: number; purchases: number; items: number }>(
    `SELECT s.*, (SELECT COUNT(*) FROM purchases p WHERE p.supplier_id = s.id) AS purchases, (SELECT COUNT(*) FROM stock_items i WHERE i.supplier_id = s.id) AS items
     FROM suppliers s ORDER BY s.active DESC, s.name`,
  );
});

export const saveSupplierFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      active: z.boolean(),
      brands: z.string().max(200).optional(),
      contact_name: z.string().max(120).optional(),
      country: z.string().max(60).optional(),
      currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Devise sur 3 lettres (MAD, EUR…)."),
      email: z.string().max(160).optional(),
      id: z.number().int().min(0),
      lead_time: z.string().max(80).optional(),
      name: z.string().trim().min(1, "Indiquez le nom du fournisseur.").max(120),
      notes: z.string().max(2000).optional(),
      payment_terms: z.string().max(120).optional(),
      phone: z.string().max(40).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("stocks", "edit");
    const vals = [
      data.name, clean(data.brands, 200), clean(data.contact_name, 120), clean(data.email, 160), clean(data.phone, 40), clean(data.country, 60),
      data.currency, clean(data.payment_terms, 120), clean(data.lead_time, 80), clean(data.notes, 2000), data.active ? 1 : 0,
    ] as const;
    if (data.id) {
      await run(
        "UPDATE suppliers SET name = ?, brands = ?, contact_name = ?, email = ?, phone = ?, country = ?, currency = ?, payment_terms = ?, lead_time = ?, notes = ?, active = ? WHERE id = ?",
        ...vals,
        data.id,
      );
    } else {
      await run(
        "INSERT INTO suppliers (name, brands, contact_name, email, phone, country, currency, payment_terms, lead_time, notes, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ...vals,
      );
    }
    await audit(me, "stocks", data.id ? "Fournisseur modifié" : "Fournisseur ajouté", data.name);
    return { ok: true };
  });

/* ---------- purchases ---------- */

export const purchasesFn = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireStaff("stocks");
  const rows = await all<{ id: number; number: string; status: string; ordered_at: string | null; expected_at: string | null; received_at: string | null; supplier: string | null; total: number | null; lines: number; pieces: number | null; received: number | null }>(
    `SELECT p.id, p.number, p.status, p.ordered_at, p.expected_at, p.received_at, s.name AS supplier,
            (SELECT SUM(l.qty * COALESCE(l.unit_cost, 0)) FROM purchase_lines l WHERE l.purchase_id = p.id) + COALESCE(p.extra_costs, 0) AS total,
            (SELECT COUNT(*) FROM purchase_lines l WHERE l.purchase_id = p.id) AS lines,
            (SELECT SUM(l.qty) FROM purchase_lines l WHERE l.purchase_id = p.id) AS pieces,
            (SELECT SUM(l.qty_received) FROM purchase_lines l WHERE l.purchase_id = p.id) AS received
     FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id ORDER BY p.id DESC`,
  );
  const costs = seesCosts(me.role);
  return { costs, rows: rows.map((r) => ({ ...r, total: costs ? r.total : null })) };
});

export const purchaseFn = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.number().int().min(0) }))
  .handler(async ({ data }) => {
    const me = await requireStaff("stocks");
    const suppliers = await all<{ id: number; name: string; currency: string }>("SELECT id, name, currency FROM suppliers ORDER BY active DESC, name");
    const costs = seesCosts(me.role);
    if (!data.id) return { costs, lines: [], purchase: null, suppliers };
    const purchase = await first<{ id: number; number: string; supplier_id: number | null; status: string; ordered_at: string | null; expected_at: string | null; received_at: string | null; extra_costs: number | null; notes: string | null; created_at: string }>(
      "SELECT id, number, supplier_id, status, ordered_at, expected_at, received_at, extra_costs, notes, created_at FROM purchases WHERE id = ?",
      data.id,
    );
    if (!purchase) throw new ProError("Achat introuvable.", "notfound");
    const lines = await all<{ id: number; item_id: number | null; product_id: number | null; ref: string | null; label: string; qty: number; qty_received: number; unit_cost: number | null }>(
      "SELECT id, item_id, product_id, ref, label, qty, qty_received, unit_cost FROM purchase_lines WHERE purchase_id = ? ORDER BY id",
      data.id,
    );
    return {
      costs,
      lines: lines.map((l) => ({ ...l, unit_cost: costs ? l.unit_cost : null })),
      purchase: { ...purchase, extra_costs: costs ? purchase.extra_costs : null },
      suppliers,
    };
  });

const lineShape = z.object({
  item_id: z.number().int().positive().nullable().optional(),
  label: z.string().trim().min(1).max(200),
  product_id: z.number().int().positive().nullable().optional(),
  qty: z.number().int().min(1).max(1e6),
  ref: z.string().max(80).nullable().optional(),
  unit_cost: money,
});

export const savePurchaseFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      expected_at: z.string().max(10).nullable().optional(),
      extra_costs: money,
      id: z.number().int().min(0),
      lines: z.array(lineShape).max(300),
      notes: z.string().max(4000).optional(),
      ordered_at: z.string().max(10).nullable().optional(),
      status: z.enum(keysOf(PURCHASE_STATUS)),
      supplier_id: z.number().int().positive().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("stocks", "edit");
    let pid = data.id;
    if (pid) {
      const cur = await first<{ status: string }>("SELECT status FROM purchases WHERE id = ?", pid);
      if (!cur) throw new ProError("Achat introuvable.", "notfound");
      const received = await first<{ n: number }>("SELECT SUM(qty_received) AS n FROM purchase_lines WHERE purchase_id = ?", pid);
      if ((received?.n ?? 0) > 0 && data.status === "brouillon") throw new ProError("Des pièces ont déjà été reçues : l'achat ne peut plus repasser en brouillon.");
      await run(
        "UPDATE purchases SET supplier_id = ?, status = ?, ordered_at = ?, expected_at = ?, extra_costs = ?, notes = ?, updated_at = datetime('now') WHERE id = ?",
        data.supplier_id ?? null, data.status, data.ordered_at || null, data.expected_at || null, data.extra_costs ?? null, clean(data.notes, 4000), pid,
      );
      const existing = await all<{ id: number; qty_received: number; item_id: number | null; product_id: number | null; ref: string | null }>(
        "SELECT id, qty_received, item_id, product_id, ref FROM purchase_lines WHERE purchase_id = ?",
        pid,
      );
      if (existing.some((l) => l.qty_received > 0)) {
        // Received lines stay; only their cost and the lines not yet received can change.
        for (const l of data.lines) {
          const match = existing.find((e) => (l.item_id && e.item_id === l.item_id) || (l.product_id && e.product_id === l.product_id) || (l.ref && e.ref === l.ref));
          if (match && match.qty_received > l.qty) throw new ProError(`« ${l.label} » : quantité inférieure à ce qui a déjà été reçu.`);
        }
        const keep = new Set<number>();
        for (const l of data.lines) {
          const match = existing.find((e) => !keep.has(e.id) && ((l.item_id && e.item_id === l.item_id) || (l.product_id && e.product_id === l.product_id) || (l.ref && e.ref === l.ref)));
          if (match) {
            keep.add(match.id);
            await run("UPDATE purchase_lines SET label = ?, qty = ?, unit_cost = ? WHERE id = ?", l.label, l.qty, l.unit_cost ?? null, match.id);
          } else {
            await run(
              "INSERT INTO purchase_lines (purchase_id, item_id, product_id, ref, label, qty, unit_cost) VALUES (?, ?, ?, ?, ?, ?, ?)",
              pid, l.item_id ?? null, l.product_id ?? null, clean(l.ref ?? undefined, 80), l.label, l.qty, l.unit_cost ?? null,
            );
          }
        }
        for (const e of existing) if (!keep.has(e.id) && e.qty_received === 0) await run("DELETE FROM purchase_lines WHERE id = ?", e.id);
        await audit(me, "stocks", "Achat modifié", `#${pid}`);
        return { id: pid };
      }
      await run("DELETE FROM purchase_lines WHERE purchase_id = ?", pid);
    } else {
      const number = await nextNumber("AC");
      const r = await run(
        "INSERT INTO purchases (number, supplier_id, status, ordered_at, expected_at, extra_costs, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        number, data.supplier_id ?? null, data.status, data.ordered_at || null, data.expected_at || null, data.extra_costs ?? null, clean(data.notes, 4000), me.id,
      );
      pid = r.id;
    }
    for (const l of data.lines)
      await run(
        "INSERT INTO purchase_lines (purchase_id, item_id, product_id, ref, label, qty, unit_cost) VALUES (?, ?, ?, ?, ?, ?, ?)",
        pid, l.item_id ?? null, l.product_id ?? null, clean(l.ref ?? undefined, 80), l.label, l.qty, l.unit_cost ?? null,
      );
    await audit(me, "stocks", data.id ? "Achat modifié" : "Achat créé", `#${pid}`);
    return { id: pid };
  });

/** Records the pieces that arrived: adds them to stock and updates the purchase cost of each article. */
export const receivePurchaseFn = createServerFn({ method: "POST" })
  .validator(z.object({ id, lines: z.array(z.object({ lineId: id, qty: z.number().int().min(0).max(1e6) })).max(300) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("stocks", "edit");
    const p = await first<{ id: number; number: string; status: string; extra_costs: number | null }>("SELECT id, number, status, extra_costs FROM purchases WHERE id = ?", data.id);
    if (!p) throw new ProError("Achat introuvable.", "notfound");
    if (p.status === "annulee") throw new ProError("Cet achat est annulé.");
    const lines = await all<{ id: number; item_id: number | null; product_id: number | null; ref: string | null; label: string; qty: number; qty_received: number; unit_cost: number | null }>(
      "SELECT * FROM purchase_lines WHERE purchase_id = ?",
      p.id,
    );
    const totalPieces = lines.reduce((a, l) => a + l.qty, 0) || 1;
    const extraPerPiece = (p.extra_costs ?? 0) / totalPieces;
    let moved = 0;
    for (const r of data.lines) {
      const l = lines.find((x) => x.id === r.lineId);
      if (!l || r.qty <= 0) continue;
      if (l.qty_received + r.qty > l.qty) throw new ProError(`« ${l.label} » : vous recevez plus que la quantité commandée.`);
      let itemId = l.item_id;
      if (!itemId && l.product_id) itemId = await itemForProduct(l.product_id);
      if (!itemId && l.ref) itemId = await itemByRef(l.ref);
      if (!itemId) {
        const c = await run("INSERT INTO stock_items (ref, label, qty) VALUES (?, ?, 0)", l.ref, l.label);
        itemId = c.id;
      }
      const cost = l.unit_cost != null ? Math.round((l.unit_cost + extraPerPiece) * 100) / 100 : null;
      // Weighted average purchase cost.
      if (cost != null) {
        const it = await first<{ qty: number; unit_cost: number | null }>("SELECT qty, unit_cost FROM stock_items WHERE id = ?", itemId);
        const before = Math.max(0, it?.qty ?? 0);
        const avg = it?.unit_cost != null && before > 0 ? (it.unit_cost * before + cost * r.qty) / (before + r.qty) : cost;
        await run("UPDATE stock_items SET unit_cost = ? WHERE id = ?", Math.round(avg * 100) / 100, itemId);
      }
      await moveStock(itemId, r.qty, "achat", { note: `Réception ${p.number}`, refId: p.id, refType: "purchase", unitCost: cost, userId: me.id });
      await run("UPDATE purchase_lines SET qty_received = qty_received + ?, item_id = ? WHERE id = ?", r.qty, itemId, l.id);
      moved += r.qty;
    }
    const after = await first<{ q: number; r: number }>("SELECT SUM(qty) AS q, SUM(qty_received) AS r FROM purchase_lines WHERE purchase_id = ?", p.id);
    const status = after && after.r >= after.q ? "recue" : after && after.r > 0 ? "partielle" : p.status;
    await run(
      "UPDATE purchases SET status = ?, received_at = CASE WHEN ? = 'recue' THEN date('now') ELSE received_at END, updated_at = datetime('now') WHERE id = ?",
      status,
      status,
      p.id,
    );
    await audit(me, "stocks", "Achat réceptionné", `${p.number} : ${moved} pièce(s)`);
    return { moved, status };
  });
