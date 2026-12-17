import { toCard, type GlamCard, type GlamProduct } from "@/glam-catalog";

import { productById } from "../catalog.server";
import { all, first } from "./db.server";

export interface ProPrice {
  /** Price shown to this professional, in MAD, or null when on request. */
  amount: number | null;
  /** pro: GLAM pro price, remise: public price less the account discount, public: public price only. */
  basis: "pro" | "remise" | "public" | null;
  publicPrice: number | null;
  discountPct: number | null;
  availability: string;
  leadTime: string | null;
}

export interface ProCard extends GlamCard {
  ref: string;
  brandSlug: string;
  type: string;
  pro: ProPrice;
}

export function publicPrice(p: GlamProduct) {
  if (!p.price) return null;
  const n = Number(p.price.replace(/[^0-9,]/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function accountDiscount(companyId: number | null) {
  if (!companyId) return null;
  const row = await first<{ discount_pct: number | null; tier_discount: number | null }>(
    `SELECT c.discount_pct, t.discount_pct AS tier_discount FROM companies c
     LEFT JOIN tiers t ON t.slug = c.tier WHERE c.id = ?`,
    companyId,
  );
  const d = row?.discount_pct ?? row?.tier_discount ?? null;
  return d && d > 0 ? d : null;
}

type PriceRow = { product_id: number; price_ht: number | null; availability: string | null; lead_time: string | null };

export async function priceRows(ids: number[]) {
  const map = new Map<number, PriceRow>();
  const uniq = [...new Set(ids)];
  for (let i = 0; i < uniq.length; i += 90) {
    const chunk = uniq.slice(i, i + 90);
    if (!chunk.length) continue;
    const rows = await all<PriceRow>(
      `SELECT product_id, price_ht, availability, lead_time FROM pro_prices WHERE product_id IN (${chunk.map(() => "?").join(",")})`,
      ...chunk,
    );
    for (const r of rows) map.set(r.product_id, r);
  }
  return map;
}

export function computePrice(p: GlamProduct, row: PriceRow | undefined, discount: number | null): ProPrice {
  const pub = publicPrice(p);
  const availability =
    row?.availability ?? ((p.stock ?? 0) > 0 ? "En stock au showroom" : "Sur commande");
  const leadTime = row?.lead_time ?? null;
  if (row?.price_ht != null) {
    const amount = discount ? row.price_ht * (1 - discount / 100) : row.price_ht;
    return { amount: Math.round(amount * 100) / 100, availability, basis: "pro", discountPct: discount, leadTime, publicPrice: pub };
  }
  if (pub != null && discount) {
    return { amount: Math.round(pub * (1 - discount / 100) * 100) / 100, availability, basis: "remise", discountPct: discount, leadTime, publicPrice: pub };
  }
  if (pub != null) return { amount: pub, availability, basis: "public", discountPct: null, leadTime, publicPrice: pub };
  return { amount: null, availability, basis: null, discountPct: null, leadTime, publicPrice: null };
}

export async function proCards(list: GlamProduct[], companyId: number | null): Promise<ProCard[]> {
  const [rows, discount] = await Promise.all([priceRows(list.map((p) => p.id)), accountDiscount(companyId)]);
  return list.map((p) => ({
    ...toCard(p),
    brandSlug: p.brandSlug,
    pro: computePrice(p, rows.get(p.id), discount),
    ref: p.ref,
    type: p.type,
  }));
}

export async function proCardsByIds(ids: number[], companyId: number | null) {
  const list = ids.map((id) => productById(id)).filter((p): p is GlamProduct => Boolean(p));
  const cards = await proCards(list, companyId);
  return new Map(cards.map((c) => [c.id, c]));
}
