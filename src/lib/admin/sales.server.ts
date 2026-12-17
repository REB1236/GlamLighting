import { productById } from "../catalog.server";
import { all, clean, first, run } from "../pro/db.server";
import { itemForProduct, moveStock } from "./stock.server";

export interface SaleLineIn {
  item_id?: number | null;
  product_id?: number | null;
  ref?: string | null;
  label: string;
  brand?: string | null;
  qty: number;
  unit_price: number;
}

/** Net stock effect of a list of lines, per stock article. */
async function effect(lines: { item_id: number | null; qty: number }[], active: boolean) {
  const m = new Map<number, number>();
  if (!active) return m;
  for (const l of lines) if (l.item_id) m.set(l.item_id, (m.get(l.item_id) ?? 0) + l.qty);
  return m;
}

/** Writes the lines of a sale and moves the stock by the difference with what was there before. */
export async function writeSale(
  saleId: number,
  number: string,
  lines: SaleLineIn[],
  active: boolean,
  userId: number,
  opts: { touchStock: boolean } = { touchStock: true },
) {
  const before = await all<{ item_id: number | null; qty: number }>("SELECT item_id, qty FROM sale_lines WHERE sale_id = ?", saleId);
  const prev = await first<{ status: string; source: string | null }>("SELECT status, source FROM sales WHERE id = ?", saleId);
  const wasCounted = (await first<{ n: number }>("SELECT COUNT(*) AS n FROM stock_moves WHERE ref_type = 'sale' AND ref_id = ?", saleId))?.n ?? 0;
  await run("DELETE FROM sale_lines WHERE sale_id = ?", saleId);
  const resolved: { item_id: number | null; qty: number }[] = [];
  let total = 0;
  for (const l of lines) {
    let itemId = l.item_id ?? null;
    if (!itemId && l.product_id && opts.touchStock) itemId = await itemForProduct(l.product_id);
    if (!itemId && l.product_id) itemId = (await first<{ id: number }>("SELECT id FROM stock_items WHERE product_id = ?", l.product_id))?.id ?? null;
    const it = itemId ? await first<{ unit_cost: number | null }>("SELECT unit_cost FROM stock_items WHERE id = ?", itemId) : null;
    const p = l.product_id ? productById(l.product_id) : null;
    await run(
      "INSERT INTO sale_lines (sale_id, item_id, product_id, ref, label, brand, qty, unit_price, unit_cost) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      saleId,
      itemId,
      l.product_id ?? null,
      clean(l.ref ?? undefined, 80) ?? p?.ref ?? null,
      l.label.slice(0, 200),
      clean(l.brand ?? undefined, 80) ?? p?.brand ?? null,
      l.qty,
      l.unit_price,
      it?.unit_cost ?? null,
    );
    resolved.push({ item_id: itemId, qty: l.qty });
    total += l.qty * l.unit_price;
  }
  // A sale imported without touching the stock keeps that choice when it is edited later.
  const importedWithoutStock = prev?.source === "import" && !wasCounted;
  if (opts.touchStock && !importedWithoutStock && (wasCounted || !prev || active)) {
    const old = await effect(before, wasCounted > 0 && prev?.status !== "annulee");
    const now = await effect(resolved, active);
    for (const itemId of new Set([...old.keys(), ...now.keys()])) {
      const diff = (old.get(itemId) ?? 0) - (now.get(itemId) ?? 0);
      if (diff) await moveStock(itemId, diff, diff < 0 ? "vente" : "retour", { note: `Vente ${number}`, refId: saleId, refType: "sale", userId });
    }
  }
  return Math.round(total * 100) / 100;
}

