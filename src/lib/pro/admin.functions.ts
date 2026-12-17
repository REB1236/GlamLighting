import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { sortList } from "../admin/sort-options";

import { normText, productById, products } from "../catalog.server";
import { assertSameOrigin, audit, hashPassword, notify, requireAdmin, requireStaff } from "./auth.server";
import { all, clean, first, nextNumber, ProError, run, storage } from "./db.server";
import { publicPrice } from "./pricing.server";

const id = z.number().int().positive();
const text = (max: number) => z.string().trim().max(max);
const num = z.number().min(0).max(1e9).nullable().optional();

/* ---------- statistics ---------- */

export const adminStatsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("dashboard");
  const [users, quotes, orders, services, months, topProducts, latest] = await Promise.all([
    first<{ pending: number; active: number; companies: number }>(
      `SELECT SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
              SUM(CASE WHEN status = 'active' AND role = 'pro' THEN 1 ELSE 0 END) AS active,
              (SELECT COUNT(*) FROM companies c WHERE EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id AND u.role = 'pro')) AS companies
       FROM users`,
    ),
    all<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM quotes GROUP BY status"),
    first<{ open: number; value: number }>(
      "SELECT SUM(CASE WHEN status NOT IN ('livree','annulee') THEN 1 ELSE 0 END) AS open, COALESCE(SUM(CASE WHEN status != 'annulee' THEN total_ht END),0) AS value FROM orders",
    ),
    first<{ n: number }>("SELECT COUNT(*) AS n FROM service_requests WHERE status = 'nouvelle'"),
    all<{ month: string; quotes: number; orders: number; value: number }>(
      `WITH m AS (
         SELECT strftime('%Y-%m', created_at) AS month, 1 AS q, 0 AS o, 0 AS v FROM quotes
         UNION ALL SELECT strftime('%Y-%m', created_at), 0, 1, COALESCE(total_ht,0) FROM orders WHERE status != 'annulee')
       SELECT month, SUM(q) AS quotes, SUM(o) AS orders, SUM(v) AS value FROM m GROUP BY month ORDER BY month DESC LIMIT 6`,
    ),
    all<{ product_id: number; qty: number; n: number }>(
      "SELECT product_id, SUM(qty) AS qty, COUNT(DISTINCT quote_id) AS n FROM quote_lines WHERE product_id IS NOT NULL GROUP BY product_id ORDER BY n DESC, qty DESC LIMIT 8",
    ),
    all<{ id: number; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }>(
      "SELECT id, title, body, link, read_at, created_at FROM notifications WHERE for_admin = 1 ORDER BY id DESC LIMIT 8",
    ),
  ]);
  return {
    latest,
    months: months.reverse(),
    orders: { open: orders?.open ?? 0, value: orders?.value ?? 0 },
    quotes: Object.fromEntries(quotes.map((q) => [q.status, q.n])) as Record<string, number>,
    services: services?.n ?? 0,
    topProducts: topProducts.map((t) => {
      const p = productById(t.product_id);
      return { brand: p?.brand ?? "", name: p?.name ?? `#${t.product_id}`, quotes: t.n, qty: t.qty, slug: p?.slug ?? "" };
    }),
    users: { active: users?.active ?? 0, companies: users?.companies ?? 0, pending: users?.pending ?? 0 },
  };
});

/* ---------- accounts and companies ---------- */

export const adminCompaniesFn = createServerFn({ method: "GET" })
  .validator(z.object({ q: z.string().max(80).optional(), status: z.string().max(20).optional() }))
  .handler(async ({ data }) => {
    await requireStaff("crm");
    const rows = await all<{
      id: number;
      name: string;
      activity: string;
      city: string | null;
      tier: string;
      advisor: string | null;
      created_at: string;
      pending: number;
      active: number;
      quotes: number;
      orders_value: number | null;
      last_activity: string | null;
      contact: string | null;
    }>(
      `SELECT c.id, c.name, c.activity, c.city, c.tier, a.name AS advisor, c.created_at,
        (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id AND u.status = 'pending') AS pending,
        (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id AND u.status = 'active') AS active,
        (SELECT COUNT(*) FROM quotes q WHERE q.company_id = c.id) AS quotes,
        (SELECT SUM(total_ht) FROM orders o WHERE o.company_id = c.id AND o.status != 'annulee') AS orders_value,
        (SELECT MAX(last_login_at) FROM users u WHERE u.company_id = c.id) AS last_activity,
        (SELECT first_name || ' ' || last_name FROM users u WHERE u.company_id = c.id ORDER BY id LIMIT 1) AS contact
       FROM companies c LEFT JOIN advisors a ON a.id = c.advisor_id
       WHERE EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id AND u.role = 'pro')
       ORDER BY pending DESC, c.id DESC`,
    );
    let list = rows;
    if (data.status === "pending") list = list.filter((r) => r.pending > 0);
    else if (data.status === "clients") list = list.filter((r) => (r.orders_value ?? 0) > 0);
    else if (data.status === "prospects") list = list.filter((r) => r.active > 0 && !(r.orders_value ?? 0));
    if (data.q?.trim()) {
      const q = normText(data.q);
      list = list.filter((r) => normText(`${r.name} ${r.contact ?? ""} ${r.city ?? ""} ${r.activity}`).includes(q));
    }
    return list;
  });

export const adminCompanyFn = createServerFn({ method: "GET" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    await requireStaff("crm");
    const company = await first<Record<string, string | number | null> & { id: number; name: string }>(
      "SELECT * FROM companies WHERE id = ?",
      data.id,
    );
    if (!company) throw new ProError("Entreprise introuvable.", "notfound");
    const [users, projects, quotes, orders, requests, advisors, tiers] = await Promise.all([
      all<{ id: number; email: string; first_name: string; last_name: string; job_title: string | null; phone: string | null; status: string; created_at: string; last_login_at: string | null }>(
        "SELECT id, email, first_name, last_name, job_title, phone, status, created_at, last_login_at FROM users WHERE company_id = ? ORDER BY id",
        data.id,
      ),
      all<{ id: number; name: string; client: string | null; location: string | null; status: string; updated_at: string; items: number }>(
        `SELECT p.id, p.name, p.client, p.location, p.status, p.updated_at,
          (SELECT COALESCE(SUM(qty),0) FROM project_items i WHERE i.project_id = p.id) AS items
         FROM projects p WHERE company_id = ? ORDER BY updated_at DESC`,
        data.id,
      ),
      all<{ id: number; number: string; status: string; total_ht: number | null; created_at: string }>(
        "SELECT id, number, status, total_ht, created_at FROM quotes WHERE company_id = ? ORDER BY id DESC",
        data.id,
      ),
      all<{ id: number; number: string; status: string; total_ht: number | null; created_at: string }>(
        "SELECT id, number, status, total_ht, created_at FROM orders WHERE company_id = ? ORDER BY id DESC",
        data.id,
      ),
      all<{ id: number; kind: string; status: string; created_at: string }>(
        "SELECT id, kind, status, created_at FROM service_requests WHERE company_id = ? ORDER BY id DESC",
        data.id,
      ),
      all<{ id: number; name: string }>("SELECT id, name FROM advisors WHERE active = 1 ORDER BY name"),
      all<{ slug: string; name: string }>("SELECT slug, name FROM tiers ORDER BY position"),
    ]);
    return { advisors, company, orders, projects, quotes, requests, tiers, users };
  });

export const setUserStatusFn = createServerFn({ method: "POST" })
  .validator(z.object({ status: z.enum(["active", "rejected", "suspended", "pending"]), userId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const admin = await requireStaff("crm", "edit");
    if (data.userId === admin.id) throw new ProError("Vous ne pouvez pas modifier votre propre compte.");
    const u = await first<{ id: number; company_id: number | null; status: string; role: string; email: string }>(
      "SELECT id, company_id, status, role, email FROM users WHERE id = ?",
      data.userId,
    );
    if (!u) throw new ProError("Utilisateur introuvable.", "notfound");
    if (u.role !== "pro" && admin.role !== "admin") throw new ProError("Seul le gérant peut modifier un compte de l'équipe.", "forbidden");
    await run(
      "UPDATE users SET status = ?, validated_at = CASE WHEN ? = 'active' THEN COALESCE(validated_at, datetime('now')) ELSE validated_at END WHERE id = ?",
      data.status,
      data.status,
      data.userId,
    );
    if (data.status !== "active") await run("DELETE FROM sessions WHERE user_id = ?", data.userId);
    if (u.status !== data.status) await audit(admin, "crm", "Compte : statut modifié", `${u.email} : ${u.status} → ${data.status}`);
    if (data.status === "active" && u.status !== "active")
      await notify({ user_id: u.id }, "Votre compte professionnel est validé", "Bienvenue dans l'espace pro GLAM lighting.", "/pro");
    return { ok: true };
  });

export const resetPasswordFn = createServerFn({ method: "POST" })
  .validator(z.object({ userId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const temp = [...bytes].map((b) => alphabet[b % alphabet.length]).join("") + "7";
    const { hash, salt } = await hashPassword(temp);
    await run("UPDATE users SET password_hash = ?, password_salt = ?, failed_logins = 0, locked_until = NULL WHERE id = ?", hash, salt, data.userId);
    await run("DELETE FROM sessions WHERE user_id = ?", data.userId);
    return { temp };
  });

export const updateCompanyFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      admin_notes: text(4000).optional(),
      advisor_id: id.nullable().optional(),
      discount_pct: z.number().min(0).max(90).nullable().optional(),
      id,
      payment_terms: text(300).optional(),
      terms_note: text(1000).optional(),
      tier: z.enum(["partner", "premium", "signature"]),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    const before = await first<{ name: string; tier: string; advisor_id: number | null; discount_pct: number | null; payment_terms: string | null }>(
      "SELECT name, tier, advisor_id, discount_pct, payment_terms FROM companies WHERE id = ?",
      data.id,
    );
    if (!before) throw new ProError("Entreprise introuvable.", "notfound");
    await run(
      "UPDATE companies SET tier = ?, advisor_id = ?, discount_pct = ?, payment_terms = ?, terms_note = ?, admin_notes = ? WHERE id = ?",
      data.tier,
      data.advisor_id ?? null,
      data.discount_pct ?? null,
      clean(data.payment_terms),
      clean(data.terms_note),
      clean(data.admin_notes),
      data.id,
    );
    const changes = [
      before.tier !== data.tier ? `niveau ${before.tier} → ${data.tier}` : null,
      (before.discount_pct ?? null) !== (data.discount_pct ?? null) ? `remise ${before.discount_pct ?? 0} % → ${data.discount_pct ?? 0} %` : null,
      (before.payment_terms ?? null) !== clean(data.payment_terms) ? `conditions « ${before.payment_terms ?? "—"} » → « ${clean(data.payment_terms) ?? "—"} »` : null,
      (before.advisor_id ?? null) !== (data.advisor_id ?? null) ? `conseiller #${before.advisor_id ?? "—"} → #${data.advisor_id ?? "—"}` : null,
    ].filter(Boolean);
    if (changes.length) await audit(me, "crm", "Compte pro : conditions modifiées", `${before.name} : ${changes.join(" ; ")}`);
    if (before.tier !== data.tier) {
      const t = await first<{ name: string }>("SELECT name FROM tiers WHERE slug = ?", data.tier);
      await notify({ company_id: data.id }, `Votre statut évolue : ${t?.name ?? data.tier}`, null, "/pro/conditions");
    }
    if (data.advisor_id && before.advisor_id !== data.advisor_id) {
      const a = await first<{ name: string }>("SELECT name FROM advisors WHERE id = ?", data.advisor_id);
      await notify({ company_id: data.id }, `${a?.name ?? "Un conseiller"} est votre conseiller GLAM`, null, "/pro");
    }
    return { ok: true };
  });

/* ---------- advisors, tiers, offers ---------- */

export const advisorsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("crm");
  return all<{ id: number; name: string; title: string | null; email: string | null; phone: string | null; whatsapp: string | null; active: number; clients: number }>(
    "SELECT a.*, (SELECT COUNT(*) FROM companies c WHERE c.advisor_id = a.id) AS clients FROM advisors a ORDER BY a.active DESC, a.name",
  );
});

export const saveAdvisorFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      active: z.boolean(),
      email: text(160).optional(),
      id: id.optional(),
      name: text(80).min(2, "Indiquez le nom."),
      phone: text(30).optional(),
      title: text(80).optional(),
      whatsapp: text(30).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    const wa = data.whatsapp ? data.whatsapp.replace(/[^0-9]/g, "") : null;
    if (data.id)
      await run(
        "UPDATE advisors SET name = ?, title = ?, email = ?, phone = ?, whatsapp = ?, active = ? WHERE id = ?",
        data.name,
        clean(data.title),
        clean(data.email),
        clean(data.phone),
        wa,
        data.active ? 1 : 0,
        data.id,
      );
    else
      await run(
        "INSERT INTO advisors (name, title, email, phone, whatsapp, active) VALUES (?, ?, ?, ?, ?, ?)",
        data.name,
        clean(data.title),
        clean(data.email),
        clean(data.phone),
        wa,
        data.active ? 1 : 0,
      );
    return { ok: true };
  });

export const programFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("crm");
  const [tiers, offers, counts] = await Promise.all([
    all<{ slug: string; name: string; position: number; discount_pct: number | null; payment_terms: string | null; perks: string | null }>(
      "SELECT * FROM tiers ORDER BY position",
    ),
    all<{ id: number; title: string; body: string | null; min_tier: string; ends_at: string | null; active: number }>(
      "SELECT id, title, body, min_tier, ends_at, active FROM offers ORDER BY id DESC",
    ),
    all<{ tier: string; n: number }>(
      "SELECT tier, COUNT(*) AS n FROM companies c WHERE EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id AND u.role = 'pro') GROUP BY tier",
    ),
  ]);
  return { counts: Object.fromEntries(counts.map((c) => [c.tier, c.n])) as Record<string, number>, offers, tiers };
});

export const saveTierFn = createServerFn({ method: "POST" })
  .validator(z.object({ discount_pct: z.number().min(0).max(90).nullable(), payment_terms: text(300).optional(), perks: text(2000).optional(), slug: z.enum(["partner", "premium", "signature"]) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    await run(
      "UPDATE tiers SET discount_pct = ?, payment_terms = ?, perks = ? WHERE slug = ?",
      data.discount_pct,
      clean(data.payment_terms),
      clean(data.perks),
      data.slug,
    );
    return { ok: true };
  });

export const saveOfferFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      active: z.boolean(),
      body: text(2000).optional(),
      delete: z.boolean().optional(),
      ends_at: text(20).optional(),
      id: id.optional(),
      min_tier: z.enum(["partner", "premium", "signature"]),
      title: text(120).min(2, "Donnez un titre à l'offre."),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    if (data.id && data.delete) await run("DELETE FROM offers WHERE id = ?", data.id);
    else if (data.id)
      await run(
        "UPDATE offers SET title = ?, body = ?, min_tier = ?, ends_at = ?, active = ? WHERE id = ?",
        data.title,
        clean(data.body),
        data.min_tier,
        clean(data.ends_at),
        data.active ? 1 : 0,
        data.id,
      );
    else
      await run(
        "INSERT INTO offers (title, body, min_tier, ends_at, active) VALUES (?, ?, ?, ?, ?)",
        data.title,
        clean(data.body),
        data.min_tier,
        clean(data.ends_at),
        data.active ? 1 : 0,
      );
    return { ok: true };
  });

/* ---------- pro prices ---------- */

export const adminPricesFn = createServerFn({ method: "GET" })
  .validator(z.object({ brand: z.string().max(40).optional(), only: z.boolean().optional(), page: z.number().int().min(1).optional(), q: z.string().max(80).optional(), sort: z.string().max(20).optional() }))
  .handler(async ({ data }) => {
    await requireStaff("catalogue");
    const rows = await all<{ product_id: number; price_ht: number | null; availability: string | null; lead_time: string | null; updated_at: string }>(
      "SELECT * FROM pro_prices",
    );
    const map = new Map(rows.map((r) => [r.product_id, r]));
    let list = products;
    if (data.brand) list = list.filter((p) => p.brandSlug === data.brand);
    if (data.only) list = list.filter((p) => map.has(p.id));
    if (data.q?.trim()) {
      const w = normText(data.q.trim()).split(/\s+/);
      list = list.filter((p) => {
        const h = normText(`${p.name} ${p.ref} ${p.brand} ${p.type} ${p.finish ?? ""}`);
        return w.every((x) => h.includes(x));
      });
    }
    if (data.sort === "prix_desc") list = sortList(list, (p) => publicPrice(p), -1);
    if (data.sort === "prix_asc") list = sortList(list, (p) => publicPrice(p), 1);
    if (data.sort === "nom") list = sortList(list, (p) => p.name, 1);
    const pages = Math.max(1, Math.ceil(list.length / 40));
    const page = Math.min(data.page ?? 1, pages);
    return {
      count: list.length,
      items: list.slice((page - 1) * 40, page * 40).map((p) => ({
        brand: p.brand,
        id: p.id,
        img: p.images[p.cardImg ?? 0]?.s ?? null,
        name: p.name,
        publicPrice: publicPrice(p),
        ref: p.ref,
        row: map.get(p.id) ?? null,
        slug: p.slug,
        stock: p.stock ?? 0,
        type: p.type,
      })),
      page,
      pages,
      set: rows.length,
    };
  });

export const setPriceFn = createServerFn({ method: "POST" })
  .validator(z.object({ availability: text(80).optional(), clear: z.boolean().optional(), lead_time: text(80).optional(), price_ht: num, productId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    if (!productById(data.productId)) throw new ProError("Produit introuvable.", "notfound");
    if (data.clear) await run("DELETE FROM pro_prices WHERE product_id = ?", data.productId);
    else
      await run(
        `INSERT INTO pro_prices (product_id, price_ht, availability, lead_time, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(product_id) DO UPDATE SET price_ht = excluded.price_ht, availability = excluded.availability,
         lead_time = excluded.lead_time, updated_at = datetime('now')`,
        data.productId,
        data.price_ht ?? null,
        clean(data.availability),
        clean(data.lead_time),
      );
    return { ok: true };
  });

/* ---------- quotes ---------- */

export const adminQuotesFn = createServerFn({ method: "GET" })
  .validator(z.object({ status: z.string().max(20).optional() }))
  .handler(async ({ data }) => {
    await requireStaff("devis");
    return all<{ id: number; number: string; kind: string; status: string; total_ht: number | null; created_at: string; updated_at: string; company: string; company_id: number; project: string | null; lines: number }>(
      `SELECT q.id, q.number, q.kind, q.status, q.total_ht, q.created_at, q.updated_at, c.name AS company, c.id AS company_id, p.name AS project,
        (SELECT COUNT(*) FROM quote_lines l WHERE l.quote_id = q.id) AS lines
       FROM quotes q JOIN companies c ON c.id = q.company_id LEFT JOIN projects p ON p.id = q.project_id
       WHERE (? = '' OR q.status = ?) ORDER BY CASE WHEN q.status IN ('envoyee','en_etude','accepte') THEN 0 ELSE 1 END, q.id DESC`,
      data.status ?? "",
      data.status ?? "",
    );
  });

export const adminQuoteFn = createServerFn({ method: "GET" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    await requireStaff("devis");
    const quote = await first<Record<string, string | number | null> & { id: number; company_id: number; status: string; number: string }>(
      `SELECT q.*, c.name AS company, c.tier, c.discount_pct AS company_discount, t.discount_pct AS tier_discount, t.name AS tier_name,
        u.first_name || ' ' || u.last_name AS requester, u.email, u.phone, p.name AS project
       FROM quotes q JOIN companies c ON c.id = q.company_id LEFT JOIN tiers t ON t.slug = c.tier
       JOIN users u ON u.id = q.user_id LEFT JOIN projects p ON p.id = q.project_id WHERE q.id = ?`,
      data.id,
    );
    if (!quote) throw new ProError("Devis introuvable.", "notfound");
    const lines = await all<{ id: number; product_id: number | null; ref: string | null; label: string; space: string | null; variant: string | null; qty: number; unit_price: number | null; discount_pct: number | null; comment: string | null; availability: string | null }>(
      "SELECT * FROM quote_lines WHERE quote_id = ? ORDER BY id",
      data.id,
    );
    const priceMap = new Map(
      (
        await all<{ product_id: number; price_ht: number | null; availability: string | null; lead_time: string | null }>(
          `SELECT product_id, price_ht, availability, lead_time FROM pro_prices WHERE product_id IN (${lines.map(() => "?").join(",") || "NULL"})`,
          ...lines.map((l) => l.product_id ?? 0),
        )
      ).map((r) => [r.product_id, r]),
    );
    const order = await first<{ id: number; number: string }>("SELECT id, number FROM orders WHERE quote_id = ?", data.id);
    const files = await all<{ id: number; filename: string; size: number | null }>("SELECT id, filename, size FROM files WHERE quote_id = ?", data.id);
    return {
      files,
      lines: lines.map((l) => {
        const p = l.product_id ? productById(l.product_id) : null;
        const pr = l.product_id ? priceMap.get(l.product_id) : undefined;
        return {
          ...l,
          img: p ? (p.images[p.cardImg ?? 0]?.s ?? null) : null,
          proPrice: pr?.price_ht ?? null,
          publicPrice: p ? publicPrice(p) : null,
          slug: p?.slug ?? null,
          stock: p?.stock ?? 0,
          suggestedAvailability: pr?.availability ?? (p && (p.stock ?? 0) > 0 ? "En stock au showroom" : "Sur commande"),
        };
      }),
      order,
      quote,
    };
  });

export const saveQuoteFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      admin_message: text(3000).optional(),
      delivery_estimate: text(120).optional(),
      id,
      lines: z.array(z.object({ availability: text(80).optional(), discount_pct: z.number().min(0).max(100).nullable().optional(), id, qty: z.number().int().min(1).max(9999), unit_price: num })).max(300),
      send: z.boolean().optional(),
      status: z.enum(["envoyee", "en_etude", "devis_envoye", "accepte", "refuse", "annule"]).optional(),
      valid_until: text(20).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireStaff("devis", "edit");
    const q = await first<{ id: number; company_id: number; number: string; status: string }>("SELECT id, company_id, number, status FROM quotes WHERE id = ?", data.id);
    if (!q) throw new ProError("Devis introuvable.", "notfound");
    let total = 0;
    let priced = true;
    for (const l of data.lines) {
      await run(
        "UPDATE quote_lines SET unit_price = ?, discount_pct = ?, availability = ?, qty = ? WHERE id = ? AND quote_id = ?",
        l.unit_price ?? null,
        l.discount_pct ?? null,
        clean(l.availability),
        l.qty,
        l.id,
        q.id,
      );
      if (l.unit_price == null) priced = false;
      else total += l.unit_price * (1 - (l.discount_pct ?? 0) / 100) * l.qty;
    }
    if (data.send && !priced) throw new ProError("Renseignez le prix de chaque ligne avant d'envoyer le devis.");
    const status = data.send ? "devis_envoye" : (data.status ?? (q.status === "envoyee" ? "en_etude" : q.status));
    await run(
      `UPDATE quotes SET admin_message = ?, valid_until = ?, delivery_estimate = ?, total_ht = ?, status = ?, updated_at = datetime('now') WHERE id = ?`,
      clean(data.admin_message),
      clean(data.valid_until),
      clean(data.delivery_estimate),
      data.lines.length ? Math.round(total * 100) / 100 : null,
      status,
      q.id,
    );
    if (status !== q.status) {
      const labels: Record<string, string> = {
        accepte: "est marqué accepté",
        annule: "est annulé",
        devis_envoye: "est prêt",
        en_etude: "est en cours d'étude",
        refuse: "est marqué refusé",
      };
      if (labels[status]) await notify({ company_id: q.company_id }, `Votre devis ${q.number} ${labels[status]}`, clean(data.admin_message), `/pro/devis/${q.id}`);
    }
    return { ok: true };
  });

/* ---------- orders ---------- */

export const createOrderFn = createServerFn({ method: "POST" })
  .validator(z.object({ delivery_address: text(300).optional(), eta: text(40).optional(), quoteId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireStaff("commandes", "edit");
    const q = await first<{ id: number; company_id: number; total_ht: number | null; number: string }>(
      "SELECT id, company_id, total_ht, number FROM quotes WHERE id = ?",
      data.quoteId,
    );
    if (!q) throw new ProError("Devis introuvable.", "notfound");
    if (await first("SELECT id FROM orders WHERE quote_id = ?", q.id)) throw new ProError("Une commande existe déjà pour ce devis.");
    const number = await nextNumber("CM");
    const o = await run(
      "INSERT INTO orders (number, company_id, quote_id, total_ht, eta, delivery_address) VALUES (?, ?, ?, ?, ?, ?)",
      number,
      q.company_id,
      q.id,
      q.total_ht,
      clean(data.eta),
      clean(data.delivery_address),
    );
    await run("INSERT INTO order_events (order_id, status, note) VALUES (?, 'confirmee', ?)", o.id, `Commande créée depuis le devis ${q.number}`);
    await run("UPDATE quotes SET status = 'accepte', updated_at = datetime('now') WHERE id = ?", q.id);
    await notify({ company_id: q.company_id }, `Commande ${number} confirmée`, data.eta ? `Livraison estimée : ${data.eta}` : null, `/pro/commandes/${o.id}`);
    return { id: o.id };
  });

export const adminOrdersFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("commandes");
  return all<{ id: number; number: string; status: string; total_ht: number | null; eta: string | null; created_at: string; company: string; company_id: number; carrier: string | null; tracking: string | null; delivery_address: string | null }>(
    `SELECT o.id, o.number, o.status, o.total_ht, o.eta, o.created_at, o.carrier, o.tracking, o.delivery_address, c.name AS company, c.id AS company_id
     FROM orders o JOIN companies c ON c.id = o.company_id
     ORDER BY CASE WHEN o.status IN ('livree','annulee') THEN 1 ELSE 0 END, o.id DESC`,
  );
});

export const updateOrderFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      carrier: text(80).optional(),
      delivery_address: text(300).optional(),
      eta: text(40).optional(),
      id,
      note: text(500).optional(),
      status: z.enum(["confirmee", "en_preparation", "expediee", "livree", "annulee"]),
      tracking: text(200).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireStaff("commandes", "edit");
    const o = await first<{ id: number; number: string; status: string; company_id: number }>("SELECT id, number, status, company_id FROM orders WHERE id = ?", data.id);
    if (!o) throw new ProError("Commande introuvable.", "notfound");
    await run(
      "UPDATE orders SET status = ?, eta = ?, carrier = ?, tracking = ?, delivery_address = ?, updated_at = datetime('now') WHERE id = ?",
      data.status,
      clean(data.eta),
      clean(data.carrier),
      clean(data.tracking),
      clean(data.delivery_address),
      o.id,
    );
    if (data.status !== o.status || data.note) {
      await run("INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)", o.id, data.status, clean(data.note));
      const labels: Record<string, string> = { annulee: "annulée", confirmee: "confirmée", en_preparation: "en préparation", expediee: "en livraison", livree: "livrée" };
      await notify({ company_id: o.company_id }, `Commande ${o.number} ${labels[data.status]}`, clean(data.note), `/pro/commandes/${o.id}`);
    }
    return { ok: true };
  });

/* ---------- service requests ---------- */

export const adminServicesFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("devis");
  return all<{ id: number; kind: string; message: string; preferred_date: string | null; status: string; admin_reply: string | null; created_at: string; company: string; company_id: number; requester: string; phone: string | null; project: string | null; product_id: number | null }>(
    `SELECT r.id, r.kind, r.message, r.preferred_date, r.status, r.admin_reply, r.created_at, c.name AS company, c.id AS company_id,
      u.first_name || ' ' || u.last_name AS requester, u.phone, p.name AS project, r.product_id
     FROM service_requests r JOIN companies c ON c.id = r.company_id JOIN users u ON u.id = r.user_id
     LEFT JOIN projects p ON p.id = r.project_id ORDER BY CASE r.status WHEN 'nouvelle' THEN 0 WHEN 'en_cours' THEN 1 ELSE 2 END, r.id DESC`,
  );
});

export const replyServiceFn = createServerFn({ method: "POST" })
  .validator(z.object({ admin_reply: text(3000).optional(), id, status: z.enum(["nouvelle", "en_cours", "traitee"]) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireStaff("devis", "edit");
    const r = await first<{ id: number; company_id: number; kind: string }>("SELECT id, company_id, kind FROM service_requests WHERE id = ?", data.id);
    if (!r) throw new ProError("Demande introuvable.", "notfound");
    await run("UPDATE service_requests SET status = ?, admin_reply = ?, updated_at = datetime('now') WHERE id = ?", data.status, clean(data.admin_reply), r.id);
    if (data.admin_reply) await notify({ company_id: r.company_id }, "Réponse à votre demande de service", clean(data.admin_reply), "/pro/services");
    return { ok: true };
  });

/* ---------- documents ---------- */

export const adminDocumentsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("media");
  const docs = await all<{ id: number; product_id: number | null; brand: string | null; kind: string; title: string; url: string | null; filename: string | null; size: number | null; min_tier: string; created_at: string }>(
    "SELECT * FROM documents ORDER BY id DESC",
  );
  return docs.map((d) => ({ ...d, product: d.product_id ? (productById(d.product_id)?.name ?? null) : null }));
});

export const saveLinkDocumentFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      brand: text(60).optional(),
      kind: z.enum(["fiche", "dwg", "bim", "ies", "notice", "certification", "catalogue"]),
      min_tier: z.enum(["partner", "premium", "signature"]),
      productRef: text(60).optional(),
      title: text(160).min(2),
      url: z.string().trim().url().max(500).refine((u) => u.startsWith("https://"), "Le lien doit commencer par https://"),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    const p = data.productRef ? products.find((x) => x.ref.toLowerCase() === data.productRef?.toLowerCase() || String(x.id) === data.productRef) : null;
    await run(
      "INSERT INTO documents (product_id, brand, kind, title, url, min_tier) VALUES (?, ?, ?, ?, ?, ?)",
      p?.id ?? null,
      clean(data.brand) ?? p?.brand ?? null,
      data.kind,
      data.title,
      data.url,
      data.min_tier,
    );
    return { ok: true };
  });

export const deleteDocumentFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    await requireAdmin();
    const d = await first<{ r2_key: string | null }>("SELECT r2_key FROM documents WHERE id = ?", data.id);
    if (d?.r2_key) {
      await storage().delete(d.r2_key);
    }
    await run("DELETE FROM documents WHERE id = ?", data.id);
    return { ok: true };
  });

export const adminProjectFn = createServerFn({ method: "GET" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    await requireStaff("projets");
    const project = await first<Record<string, string | number | null> & { id: number; company_id: number }>(
      "SELECT p.*, c.name AS company FROM projects p JOIN companies c ON c.id = p.company_id WHERE p.id = ?",
      data.id,
    );
    if (!project) throw new ProError("Projet introuvable.", "notfound");
    const items = await all<{ id: number; product_id: number; qty: number; comment: string | null; variant: string | null; space: string }>(
      "SELECT i.id, i.product_id, i.qty, i.comment, i.variant, s.name AS space FROM project_items i JOIN project_spaces s ON s.id = i.space_id WHERE i.project_id = ? ORDER BY s.position, i.id",
      data.id,
    );
    const files = await all<{ id: number; kind: string; filename: string; size: number | null }>(
      "SELECT id, kind, filename, size FROM files WHERE project_id = ?",
      data.id,
    );
    return {
      files,
      items: items.map((i) => {
        const p = productById(i.product_id);
        return { ...i, brand: p?.brand ?? "", img: p ? (p.images[p.cardImg ?? 0]?.s ?? null) : null, name: p?.name ?? "", ref: p?.ref ?? "", slug: p?.slug ?? "" };
      }),
      project,
    };
  });
