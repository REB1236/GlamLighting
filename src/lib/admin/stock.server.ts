import { productById } from "../catalog.server";
import { notify } from "../pro/auth.server";
import { all, first, ProError, run } from "../pro/db.server";
import { seesCosts } from "../pro/perms";

export function priceNumber(s: string | null | undefined) {
  if (!s) return null;
  const n = Number(s.replace(/[^\d,]/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export interface StockItem {
  id: number;
  product_id: number | null;
  ref: string | null;
  label: string;
  brand: string | null;
  location: string | null;
  qty: number;
  min_qty: number | null;
  unit_cost: number | null;
  sale_price: number | null;
  supplier_id: number | null;
  notes: string | null;
  updated_at: string;
}

/** Adds product details (photo, link, current site price) and hides purchase costs from sales staff. */
export function present(item: StockItem, role: string) {
  const p = item.product_id ? productById(item.product_id) : null;
  return {
    ...item,
    img: p ? (p.images[p.cardImg ?? 0]?.s ?? null) : null,
    sale_price: item.sale_price ?? priceNumber(p?.price),
    slug: p?.slug ?? null,
    unit_cost: seesCosts(role) ? item.unit_cost : null,
  };
}

async function settingOn(key: string, fallback = true) {
  const r = await first<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
  return r ? r.value === "1" : fallback;
}

/** Changes a stock quantity and records why. Returns the new quantity. */
export async function moveStock(
  itemId: number,
  delta: number,
  kind: string,
  opts: { note?: string | null; refType?: string; refId?: number; unitCost?: number | null; userId?: number; absolute?: boolean } = {},
) {
  const item = await first<{ id: number; qty: number; min_qty: number | null; label: string }>("SELECT id, qty, min_qty, label FROM stock_items WHERE id = ?", itemId);
  if (!item) throw new ProError("Article de stock introuvable.", "notfound");
  let after: number;
  let before: number;
  if (opts.absolute) {
    before = item.qty;
    after = delta;
    await run("UPDATE stock_items SET qty = ?, updated_at = datetime('now') WHERE id = ?", after, itemId);
  } else {
    if (delta === 0) return item.qty;
    // Added to what is in the database at that very moment: two sales at once cannot lose a movement.
    const row = await first<{ qty: number }>("UPDATE stock_items SET qty = qty + ?, updated_at = datetime('now') WHERE id = ? RETURNING qty", delta, itemId);
    after = row?.qty ?? item.qty + delta;
    before = after - delta;
  }
  const change = after - before;
  await run(
    "INSERT INTO stock_moves (item_id, delta, qty_after, kind, unit_cost, ref_type, ref_id, note, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    itemId,
    change,
    after,
    kind,
    opts.unitCost ?? null,
    opts.refType ?? null,
    opts.refId ?? null,
    opts.note ?? null,
    opts.userId ?? null,
  );
  const threshold = item.min_qty ?? 0;
  if (change < 0 && after <= threshold && before > threshold && (await settingOn("auto_low_stock"))) {
    await notify(
      { admin: true },
      after <= 0 ? `Rupture : ${item.label}` : `Stock bas : ${item.label}`,
      after <= 0 ? "Plus aucune pièce en stock." : `Il reste ${after} pièce(s), seuil fixé à ${threshold}.`,
      `/pro/admin/stocks/${itemId}`,
    );
  }
  return after;
}

/** Finds the stock line of a catalogue product, creating it at zero if needed. */
export async function itemForProduct(productId: number) {
  const row = await first<{ id: number }>("SELECT id FROM stock_items WHERE product_id = ?", productId);
  if (row) return row.id;
  const p = productById(productId);
  if (!p) throw new ProError("Produit introuvable.", "notfound");
  const r = await run(
    "INSERT INTO stock_items (product_id, ref, label, brand, qty) VALUES (?, ?, ?, ?, 0)",
    p.id,
    p.ref,
    p.name,
    p.brand,
  );
  return r.id;
}

/** Finds a stock line by reference (exact, case-insensitive). */
export async function itemByRef(ref: string) {
  const r = ref.trim().toLowerCase();
  if (!r) return null;
  const row = await first<{ id: number }>("SELECT id FROM stock_items WHERE lower(ref) = ? LIMIT 1", r);
  return row?.id ?? null;
}

export async function stockValue() {
  const r = await first<{ v: number | null; n: number | null; pieces: number | null }>(
    "SELECT SUM(CASE WHEN qty > 0 THEN qty * COALESCE(unit_cost, 0) END) AS v, COUNT(*) AS n, SUM(CASE WHEN qty > 0 THEN qty END) AS pieces FROM stock_items",
  );
  const missing = await first<{ n: number }>("SELECT COUNT(*) AS n FROM stock_items WHERE qty > 0 AND unit_cost IS NULL");
  return { items: r?.n ?? 0, missingCost: missing?.n ?? 0, pieces: r?.pieces ?? 0, value: r?.v ?? 0 };
}

export async function lowStock(limit = 20) {
  return all<StockItem>(
    "SELECT * FROM stock_items WHERE min_qty IS NOT NULL AND qty <= min_qty ORDER BY qty, label LIMIT ?",
    limit,
  );
}
