import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { brands, specRows } from "@/glam-catalog";

import { normText, productById, productBySlugServer, products } from "../catalog.server";
import { assertSameOrigin, notify, requireCompanyUser, requireUser } from "./auth.server";
import { all, clean, first, nextNumber, ProError, run, storage } from "./db.server";
import { accountDiscount, computePrice, proCards, proCardsByIds, priceRows } from "./pricing.server";
import { isStaff } from "@/lib/pro/perms";

const id = z.number().int().positive();
const text = (max: number) => z.string().trim().max(max);

export const DEFAULT_SPACES = ["Salon", "Salle à manger", "Cuisine", "Chambres", "Hall et réception", "Terrasse"];

export const PROJECT_KINDS = [
  "Résidence privée",
  "Appartement",
  "Villa",
  "Hôtel",
  "Restaurant",
  "Bureaux",
  "Commerce",
  "Promotion immobilière",
  "Autre",
] as const;

export const SERVICE_KINDS = {
  etude: "Étude d'éclairage",
  selection: "Sélection personnalisée de luminaires",
  technique: "Recommandation technique",
  accompagnement: "Accompagnement sur un projet architectural",
  budget: "Proposition budgétaire",
  rdv: "Rendez-vous au showroom",
  prix: "Demande de prix personnalisé",
} as const;

async function ownProject(projectId: number, companyId: number) {
  const p = await first<Record<string, string | number | null> & { id: number; name: string }>(
    "SELECT * FROM projects WHERE id = ? AND company_id = ?",
    projectId,
    companyId,
  );
  if (!p) throw new ProError("Projet introuvable.", "notfound");
  return p;
}

async function touch(projectId: number) {
  await run("UPDATE projects SET updated_at = datetime('now') WHERE id = ?", projectId);
}

/* ---------- dashboard ---------- */

export const dashboardFn = createServerFn({ method: "GET" }).handler(async () => {
  const u = await requireCompanyUser();
  const c = u.company_id;
  const [projects, quotes, orders, favs, recent, notes, company, offers] = await Promise.all([
    first<{ n: number }>("SELECT COUNT(*) AS n FROM projects WHERE company_id = ? AND status != 'archive'", c),
    first<{ pending: number; received: number }>(
      `SELECT SUM(CASE WHEN status IN ('envoyee','en_etude') THEN 1 ELSE 0 END) AS pending,
              SUM(CASE WHEN status = 'devis_envoye' THEN 1 ELSE 0 END) AS received FROM quotes WHERE company_id = ?`,
      c,
    ),
    first<{ n: number }>("SELECT COUNT(*) AS n FROM orders WHERE company_id = ? AND status != 'livree' AND status != 'annulee'", c),
    first<{ n: number }>("SELECT COUNT(*) AS n FROM favorites WHERE user_id = ?", u.id),
    all<{ id: number; name: string; client: string | null; location: string | null; updated_at: string; items: number }>(
      `SELECT p.id, p.name, p.client, p.location, p.updated_at,
        (SELECT COALESCE(SUM(qty),0) FROM project_items i WHERE i.project_id = p.id) AS items
       FROM projects p WHERE p.company_id = ? AND p.status != 'archive'
       ORDER BY COALESCE(p.viewed_at, p.updated_at) DESC LIMIT 4`,
      c,
    ),
    all<{ id: number; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }>(
      `SELECT id, title, body, link, read_at, created_at FROM notifications
       WHERE for_admin = 0 AND (company_id = ? OR user_id = ?) ORDER BY id DESC LIMIT 5`,
      c,
      u.id,
    ),
    first<{ tier: string; tier_name: string; perks: string | null }>(
      "SELECT c.tier, t.name AS tier_name, t.perks FROM companies c LEFT JOIN tiers t ON t.slug = c.tier WHERE c.id = ?",
      c,
    ),
    all<{ id: number; title: string; body: string | null; ends_at: string | null }>(
      `SELECT o.id, o.title, o.body, o.ends_at FROM offers o
       JOIN tiers mt ON mt.slug = o.min_tier
       JOIN companies c ON c.id = ? JOIN tiers ct ON ct.slug = c.tier
       WHERE o.active = 1 AND ct.position >= mt.position AND (o.ends_at IS NULL OR o.ends_at >= date('now'))
       ORDER BY o.id DESC LIMIT 3`,
      c,
    ),
  ]);
  const lastQuotes = await all<{ id: number; number: string; status: string; total_ht: number | null; updated_at: string }>(
    "SELECT id, number, status, total_ht, updated_at FROM quotes WHERE company_id = ? ORDER BY updated_at DESC LIMIT 4",
    c,
  );
  return {
    company,
    counts: {
      favorites: favs?.n ?? 0,
      orders: orders?.n ?? 0,
      projects: projects?.n ?? 0,
      quotesPending: quotes?.pending ?? 0,
      quotesReceived: quotes?.received ?? 0,
    },
    lastQuotes,
    notes,
    offers,
    recent,
  };
});

/* ---------- projects ---------- */

export const listProjectsFn = createServerFn({ method: "GET" })
  .validator(z.object({ archived: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const u = await requireCompanyUser();
    return all<{
      id: number;
      name: string;
      client: string | null;
      location: string | null;
      kind: string | null;
      target_date: string | null;
      status: string;
      updated_at: string;
      items: number;
      spaces: number;
    }>(
      `SELECT p.id, p.name, p.client, p.location, p.kind, p.target_date, p.status, p.updated_at,
        (SELECT COALESCE(SUM(qty),0) FROM project_items i WHERE i.project_id = p.id) AS items,
        (SELECT COUNT(*) FROM project_spaces s WHERE s.project_id = p.id) AS spaces
       FROM projects p WHERE p.company_id = ? AND (p.status = 'archive') = ? ORDER BY p.updated_at DESC`,
      u.company_id,
      data.archived ? 1 : 0,
    );
  });

const projectFields = z.object({
  budget: text(80).optional(),
  client: text(120).optional(),
  kind: text(60).optional(),
  location: text(120).optional(),
  name: text(120).min(2, "Donnez un nom au projet."),
  notes: text(3000).optional(),
  target_date: text(20).optional(),
});

export const createProjectFn = createServerFn({ method: "POST" })
  .validator(projectFields.extend({ spaces: z.array(text(60)).max(30).optional() }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireCompanyUser();
    const p = await run(
      `INSERT INTO projects (company_id, user_id, name, client, location, kind, budget, target_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      u.company_id,
      u.id,
      data.name,
      clean(data.client),
      clean(data.location),
      clean(data.kind),
      clean(data.budget),
      clean(data.target_date),
      clean(data.notes),
    );
    const spaces = (data.spaces ?? DEFAULT_SPACES).filter(Boolean);
    for (const [i, s] of spaces.entries())
      await run("INSERT INTO project_spaces (project_id, name, position) VALUES (?, ?, ?)", p.id, s, i);
    return { id: p.id };
  });

export const updateProjectFn = createServerFn({ method: "POST" })
  .validator(projectFields.extend({ id, status: z.enum(["en_cours", "termine", "archive"]).optional() }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireCompanyUser();
    const cur = await ownProject(data.id, u.company_id);
    await run(
      `UPDATE projects SET name = ?, client = ?, location = ?, kind = ?, budget = ?, target_date = ?, notes = ?, status = ?,
       updated_at = datetime('now') WHERE id = ?`,
      data.name,
      clean(data.client),
      clean(data.location),
      clean(data.kind),
      clean(data.budget),
      clean(data.target_date),
      clean(data.notes),
      data.status ?? (cur.status as string),
      data.id,
    );
    return { ok: true };
  });

export const getProjectFn = createServerFn({ method: "GET" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    const u = await requireCompanyUser();
    const project = await ownProject(data.id, u.company_id);
    await run("UPDATE projects SET viewed_at = datetime('now') WHERE id = ?", data.id);
    const [spaces, items, files, quotes] = await Promise.all([
      all<{ id: number; name: string; position: number }>(
        "SELECT id, name, position FROM project_spaces WHERE project_id = ? ORDER BY position, id",
        data.id,
      ),
      all<{ id: number; space_id: number; product_id: number; variant: string | null; qty: number; comment: string | null }>(
        "SELECT id, space_id, product_id, variant, qty, comment FROM project_items WHERE project_id = ? ORDER BY id",
        data.id,
      ),
      all<{ id: number; kind: string; filename: string; mime: string | null; size: number | null; created_at: string }>(
        "SELECT id, kind, filename, mime, size, created_at FROM files WHERE project_id = ? ORDER BY id DESC",
        data.id,
      ),
      all<{ id: number; number: string; status: string; created_at: string }>(
        "SELECT id, number, status, created_at FROM quotes WHERE project_id = ? AND company_id = ? ORDER BY id DESC",
        data.id,
        u.company_id,
      ),
    ]);
    const cards = await proCardsByIds(items.map((i) => i.product_id), u.company_id);
    const lines = items.map((i) => {
      const p = productById(i.product_id);
      const spec = p ? specRows(p).slice(0, 2) : [];
      return { ...i, card: cards.get(i.product_id) ?? null, spec };
    });
    return { files, lines, project, quotes, spaces };
  });

export const spaceFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      action: z.enum(["add", "rename", "delete"]),
      name: text(60).optional(),
      projectId: id,
      spaceId: id.optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireCompanyUser();
    await ownProject(data.projectId, u.company_id);
    if (data.action === "add") {
      if (!data.name) throw new ProError("Nommez l'espace.");
      const pos = await first<{ m: number }>("SELECT COALESCE(MAX(position),0) + 1 AS m FROM project_spaces WHERE project_id = ?", data.projectId);
      await run("INSERT INTO project_spaces (project_id, name, position) VALUES (?, ?, ?)", data.projectId, data.name, pos?.m ?? 0);
    } else if (data.action === "rename" && data.spaceId && data.name) {
      await run("UPDATE project_spaces SET name = ? WHERE id = ? AND project_id = ?", data.name, data.spaceId, data.projectId);
    } else if (data.action === "delete" && data.spaceId) {
      await run("DELETE FROM project_items WHERE space_id = ? AND project_id = ?", data.spaceId, data.projectId);
      await run("DELETE FROM project_spaces WHERE id = ? AND project_id = ?", data.spaceId, data.projectId);
    }
    await touch(data.projectId);
    return { ok: true };
  });

export const addItemFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      comment: text(500).optional(),
      newProject: text(120).optional(),
      newSpace: text(60).optional(),
      productId: id,
      projectId: id.optional(),
      qty: z.number().int().min(1).max(9999),
      spaceId: id.optional(),
      variant: text(120).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireCompanyUser();
    if (!productById(data.productId)) throw new ProError("Produit introuvable.", "notfound");
    let projectId = data.projectId;
    if (!projectId) {
      if (!data.newProject) throw new ProError("Choisissez un projet ou créez-en un.");
      projectId = (
        await run(
          "INSERT INTO projects (company_id, user_id, name) VALUES (?, ?, ?)",
          u.company_id,
          u.id,
          data.newProject,
        )
      ).id;
    } else await ownProject(projectId, u.company_id);
    let spaceId = data.spaceId;
    if (spaceId) {
      const s = await first("SELECT id FROM project_spaces WHERE id = ? AND project_id = ?", spaceId, projectId);
      if (!s) spaceId = undefined;
    }
    if (!spaceId) {
      const name = data.newSpace || "Sélection";
      const found = await first<{ id: number }>("SELECT id FROM project_spaces WHERE project_id = ? AND name = ?", projectId, name);
      spaceId =
        found?.id ??
        (
          await run(
            "INSERT INTO project_spaces (project_id, name, position) VALUES (?, ?, (SELECT COALESCE(MAX(position),0)+1 FROM project_spaces WHERE project_id = ?))",
            projectId,
            name,
            projectId,
          )
        ).id;
    }
    await run(
      "INSERT INTO project_items (project_id, space_id, product_id, variant, qty, comment) VALUES (?, ?, ?, ?, ?, ?)",
      projectId,
      spaceId,
      data.productId,
      clean(data.variant),
      data.qty,
      clean(data.comment),
    );
    await touch(projectId);
    return { projectId };
  });

export const updateItemFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      comment: text(500).optional(),
      delete: z.boolean().optional(),
      itemId: id,
      projectId: id,
      qty: z.number().int().min(1).max(9999).optional(),
      spaceId: id.optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireCompanyUser();
    await ownProject(data.projectId, u.company_id);
    if (data.delete) await run("DELETE FROM project_items WHERE id = ? AND project_id = ?", data.itemId, data.projectId);
    else {
      if (data.spaceId && !(await first("SELECT id FROM project_spaces WHERE id = ? AND project_id = ?", data.spaceId, data.projectId)))
        throw new ProError("Espace introuvable.");
      await run(
        `UPDATE project_items SET qty = COALESCE(?, qty), comment = ?, space_id = COALESCE(?, space_id)
         WHERE id = ? AND project_id = ?`,
        data.qty ?? null,
        clean(data.comment),
        data.spaceId ?? null,
        data.itemId,
        data.projectId,
      );
    }
    await touch(data.projectId);
    return { ok: true };
  });

export const deleteFileFn = createServerFn({ method: "POST" })
  .validator(z.object({ fileId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireCompanyUser();
    const f = await first<{ id: number; r2_key: string }>(
      "SELECT id, r2_key FROM files WHERE id = ? AND owner_company_id = ?",
      data.fileId,
      u.company_id,
    );
    if (!f) throw new ProError("Fichier introuvable.", "notfound");
    await storage().delete(f.r2_key);
    await run("DELETE FROM files WHERE id = ?", f.id);
    return { ok: true };
  });

/* ---------- quotes ---------- */

async function createQuote(
  u: { id: number; company_id: number; first_name: string; last_name: string },
  lines: { productId: number | null; label?: string; qty: number; space?: string | null; variant?: string | null; comment?: string | null }[],
  message: string | null,
  projectId: number | null,
  kind = "devis",
) {
  if (!lines.length && !message) throw new ProError("La demande est vide.");
  const number = await nextNumber("DV");
  const q = await run(
    "INSERT INTO quotes (number, company_id, user_id, project_id, kind, message) VALUES (?, ?, ?, ?, ?, ?)",
    number,
    u.company_id,
    u.id,
    projectId,
    kind,
    message,
  );
  for (const l of lines) {
    const p = l.productId ? productById(l.productId) : null;
    await run(
      "INSERT INTO quote_lines (quote_id, product_id, ref, label, space, variant, qty, comment) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      q.id,
      p?.id ?? null,
      p?.ref ?? null,
      p ? `${p.brand} ${p.name}` : (l.label ?? "Article"),
      l.space ?? null,
      l.variant ?? null,
      l.qty,
      l.comment ?? null,
    );
  }
  const company = await first<{ name: string }>("SELECT name FROM companies WHERE id = ?", u.company_id);
  await notify(
    { admin: true },
    `Demande de ${kind === "prix" ? "prix" : "devis"} ${number}`,
    `${company?.name ?? ""} · ${u.first_name} ${u.last_name} · ${lines.length} ligne(s)`,
    `/pro/admin/devis/${q.id}`,
  );
  await notify({ company_id: u.company_id }, `Demande ${number} envoyée`, "Votre conseiller vous répond avec un devis.", `/pro/devis/${q.id}`);
  return { id: q.id, number };
}

export const projectToQuoteFn = createServerFn({ method: "POST" })
  .validator(z.object({ message: text(3000).optional(), projectId: id, spaceIds: z.array(id).optional() }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireCompanyUser();
    const project = await ownProject(data.projectId, u.company_id);
    const items = await all<{ product_id: number; qty: number; variant: string | null; comment: string | null; space: string; space_id: number }>(
      `SELECT i.product_id, i.qty, i.variant, i.comment, s.name AS space, s.id AS space_id FROM project_items i
       JOIN project_spaces s ON s.id = i.space_id WHERE i.project_id = ? ORDER BY s.position, i.id`,
      data.projectId,
    );
    const chosen = data.spaceIds?.length ? items.filter((i) => data.spaceIds?.includes(i.space_id)) : items;
    if (!chosen.length) throw new ProError("Ajoutez des luminaires au projet avant de demander un devis.");
    const res = await createQuote(
      u,
      chosen.map((i) => ({ comment: i.comment, productId: i.product_id, qty: i.qty, space: i.space, variant: i.variant })),
      clean(data.message) ?? `Projet ${project.name}`,
      data.projectId,
    );
    await touch(data.projectId);
    return res;
  });

export const quickQuoteFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      kind: z.enum(["devis", "prix"]),
      lines: z.array(z.object({ productId: id, qty: z.number().int().min(1).max(9999), variant: text(120).optional() })).max(200),
      message: text(3000).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireCompanyUser();
    return createQuote(
      u,
      data.lines.map((l) => ({ productId: l.productId, qty: l.qty, variant: l.variant })),
      clean(data.message),
      null,
      data.kind,
    );
  });

export const QUOTE_STATUS: Record<string, string> = {
  accepte: "Accepté",
  annule: "Annulé",
  devis_envoye: "Devis reçu",
  en_etude: "En étude",
  envoyee: "Demande envoyée",
  refuse: "Refusé",
};

export const listQuotesFn = createServerFn({ method: "GET" }).handler(async () => {
  const u = await requireCompanyUser();
  return all<{
    id: number;
    number: string;
    kind: string;
    status: string;
    total_ht: number | null;
    created_at: string;
    updated_at: string;
    project: string | null;
    lines: number;
  }>(
    `SELECT q.id, q.number, q.kind, q.status, q.total_ht, q.created_at, q.updated_at, p.name AS project,
      (SELECT COUNT(*) FROM quote_lines l WHERE l.quote_id = q.id) AS lines
     FROM quotes q LEFT JOIN projects p ON p.id = q.project_id WHERE q.company_id = ? ORDER BY q.id DESC`,
    u.company_id,
  );
});

export const getQuoteFn = createServerFn({ method: "GET" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    const u = await requireCompanyUser();
    const quote = await first<Record<string, string | number | null> & { id: number; status: string; number: string }>(
      `SELECT q.*, p.name AS project FROM quotes q LEFT JOIN projects p ON p.id = q.project_id WHERE q.id = ? AND q.company_id = ?`,
      data.id,
      u.company_id,
    );
    if (!quote) throw new ProError("Devis introuvable.", "notfound");
    const lines = await all<{
      id: number;
      product_id: number | null;
      ref: string | null;
      label: string;
      space: string | null;
      variant: string | null;
      qty: number;
      unit_price: number | null;
      discount_pct: number | null;
      comment: string | null;
      availability: string | null;
    }>("SELECT * FROM quote_lines WHERE quote_id = ? ORDER BY id", data.id);
    const cards = await proCardsByIds(lines.map((l) => l.product_id ?? 0).filter(Boolean), u.company_id);
    const files = await all<{ id: number; filename: string; size: number | null }>(
      "SELECT id, filename, size FROM files WHERE quote_id = ? ORDER BY id",
      data.id,
    );
    const order = await first<{ id: number; number: string }>("SELECT id, number FROM orders WHERE quote_id = ?", data.id);
    return {
      files,
      lines: lines.map((l) => ({ ...l, img: l.product_id ? (cards.get(l.product_id)?.img ?? null) : null, slug: l.product_id ? (cards.get(l.product_id)?.slug ?? null) : null })),
      order,
      quote,
    };
  });

export const respondQuoteFn = createServerFn({ method: "POST" })
  .validator(z.object({ decision: z.enum(["accepte", "refuse", "annule"]), id, message: text(1000).optional() }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireCompanyUser();
    const q = await first<{ id: number; number: string; status: string }>(
      "SELECT id, number, status FROM quotes WHERE id = ? AND company_id = ?",
      data.id,
      u.company_id,
    );
    if (!q) throw new ProError("Devis introuvable.", "notfound");
    if (data.decision === "annule" && !["envoyee", "en_etude"].includes(q.status))
      throw new ProError("Cette demande ne peut plus être annulée.");
    if (data.decision !== "annule" && q.status !== "devis_envoye")
      throw new ProError("Aucun devis à valider pour le moment.");
    await run("UPDATE quotes SET status = ?, updated_at = datetime('now') WHERE id = ?", data.decision, q.id);
    const label = { accepte: "accepté", annule: "annulé", refuse: "refusé" }[data.decision];
    await notify(
      { admin: true },
      `Devis ${q.number} ${label} par le client`,
      clean(data.message),
      `/pro/admin/devis/${q.id}`,
    );
    return { ok: true };
  });

/* ---------- orders ---------- */

export const ORDER_STATUS: Record<string, string> = {
  annulee: "Annulée",
  confirmee: "Confirmée",
  en_preparation: "En préparation",
  expediee: "En livraison",
  livree: "Livrée",
};

export const listOrdersFn = createServerFn({ method: "GET" }).handler(async () => {
  const u = await requireCompanyUser();
  return all<{ id: number; number: string; status: string; total_ht: number | null; eta: string | null; created_at: string; quote: string | null }>(
    `SELECT o.id, o.number, o.status, o.total_ht, o.eta, o.created_at, q.number AS quote
     FROM orders o LEFT JOIN quotes q ON q.id = o.quote_id WHERE o.company_id = ? ORDER BY o.id DESC`,
    u.company_id,
  );
});

export const getOrderFn = createServerFn({ method: "GET" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    const u = await requireCompanyUser();
    const order = await first<Record<string, string | number | null> & { id: number; quote_id: number | null; status: string }>(
      "SELECT o.*, q.number AS quote_number FROM orders o LEFT JOIN quotes q ON q.id = o.quote_id WHERE o.id = ? AND o.company_id = ?",
      data.id,
      u.company_id,
    );
    if (!order) throw new ProError("Commande introuvable.", "notfound");
    const [events, lines] = await Promise.all([
      all<{ id: number; status: string; note: string | null; created_at: string }>(
        "SELECT id, status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id",
        data.id,
      ),
      order.quote_id
        ? all<{ id: number; label: string; ref: string | null; qty: number; unit_price: number | null; discount_pct: number | null; availability: string | null; space: string | null }>(
            "SELECT id, label, ref, qty, unit_price, discount_pct, availability, space FROM quote_lines WHERE quote_id = ? ORDER BY id",
            order.quote_id,
          )
        : Promise.resolve([]),
    ]);
    return { events, lines, order };
  });

/* ---------- favourites, catalogue, comparison ---------- */

export const toggleFavoriteFn = createServerFn({ method: "POST" })
  .validator(z.object({ productId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireUser();
    const had = await first("SELECT 1 FROM favorites WHERE user_id = ? AND product_id = ?", u.id, data.productId);
    if (had) await run("DELETE FROM favorites WHERE user_id = ? AND product_id = ?", u.id, data.productId);
    else await run("INSERT INTO favorites (user_id, product_id) VALUES (?, ?)", u.id, data.productId);
    return { favorite: !had };
  });

export const favoritesFn = createServerFn({ method: "GET" }).handler(async () => {
  const u = await requireUser();
  const rows = await all<{ product_id: number }>("SELECT product_id FROM favorites WHERE user_id = ? ORDER BY created_at DESC", u.id);
  const list = rows.map((r) => productById(r.product_id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  return proCards(list, u.company_id);
});

const PAGE = 36;

export const proCatalogueFn = createServerFn({ method: "GET" })
  .validator(
    z.object({
      brand: z.string().max(40).optional(),
      dispo: z.boolean().optional(),
      page: z.number().int().min(1).optional(),
      q: z.string().max(80).optional(),
      type: z.string().max(60).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const u = await requireUser();
    let list = products;
    if (data.brand) list = list.filter((p) => p.brandSlug === data.brand);
    const types = new Map<string, number>();
    for (const p of list) types.set(p.type, (types.get(p.type) ?? 0) + 1);
    if (data.type) list = list.filter((p) => p.type === data.type);
    if (data.dispo) list = list.filter((p) => (p.stock ?? 0) > 0);
    if (data.q?.trim()) {
      const words = normText(data.q.trim()).split(/\s+/);
      list = list.filter((p) => {
        const hay = normText([p.name, p.ref, p.brand, p.type, p.finish ?? "", p.family ?? "", p.collection ?? ""].join(" "));
        return words.every((w) => hay.includes(w));
      });
    }
    // Édition brands first, Eglo after, so the high-end pieces lead.
    const rank = (b: string) => (b === "eglo" ? 1 : 0);
    list = [...list].sort((a, b) => rank(a.brandSlug) - rank(b.brandSlug));
    const pages = Math.max(1, Math.ceil(list.length / PAGE));
    const page = Math.min(data.page ?? 1, pages);
    const cards = await proCards(list.slice((page - 1) * PAGE, page * PAGE), u.company_id);
    const favs = new Set(
      (await all<{ product_id: number }>("SELECT product_id FROM favorites WHERE user_id = ?", u.id)).map((r) => r.product_id),
    );
    return {
      brands: brands.map((b) => ({ count: products.filter((p) => p.brandSlug === b.slug).length, name: b.name, slug: b.slug })),
      count: list.length,
      items: cards.map((c) => ({ ...c, favorite: favs.has(c.id) })),
      page,
      pages,
      types: [...types.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ count, name })),
    };
  });

export const proProductFn = createServerFn({ method: "GET" })
  .validator(z.object({ slug: z.string().max(200) }))
  .handler(async ({ data }) => {
    const u = await requireUser();
    const p = productBySlugServer(data.slug);
    if (!p) throw new ProError("Produit introuvable.", "notfound");
    const [rows, discount, fav, projects, docs] = await Promise.all([
      priceRows([p.id]),
      accountDiscount(u.company_id),
      first("SELECT 1 FROM favorites WHERE user_id = ? AND product_id = ?", u.id, p.id),
      u.company_id
        ? all<{ id: number; name: string }>(
            "SELECT id, name FROM projects WHERE company_id = ? AND status != 'archive' ORDER BY updated_at DESC",
            u.company_id,
          )
        : Promise.resolve([]),
      all<{ id: number; kind: string; title: string; url: string | null; filename: string | null; size: number | null }>(
        "SELECT id, kind, title, url, filename, size FROM documents WHERE product_id = ? ORDER BY kind, id",
        p.id,
      ),
    ]);
    const spaces = projects.length
      ? await all<{ id: number; project_id: number; name: string }>(
          `SELECT id, project_id, name FROM project_spaces WHERE project_id IN (${projects.map(() => "?").join(",")}) ORDER BY position, id`,
          ...projects.map((x) => x.id),
        )
      : [];
    return {
      docs,
      favorite: Boolean(fav),
      pro: computePrice(p, rows.get(p.id), discount),
      product: p,
      projects: projects.map((x) => ({ ...x, spaces: spaces.filter((s) => s.project_id === x.id) })),
      specs: specRows(p),
    };
  });

export const compareFn = createServerFn({ method: "GET" })
  .validator(z.object({ ids: z.array(id).max(4) }))
  .handler(async ({ data }) => {
    const u = await requireUser();
    const list = data.ids.map((i) => productById(i)).filter((p): p is NonNullable<typeof p> => Boolean(p));
    const cards = await proCards(list, u.company_id);
    return list.map((p, i) => ({ card: cards[i], product: { brand: p.brand, desc: p.desc[0] ?? "", fiche: p.fiche, specs: specRows(p) } }));
  });

/* ---------- library ---------- */

export const DOC_KINDS: Record<string, string> = {
  bim: "Modèle BIM / Revit",
  catalogue: "Catalogue fabricant",
  certification: "Certification",
  dwg: "Plan DWG / CAD",
  fiche: "Fiche technique",
  ies: "Photométrie IES / LDT",
  notice: "Notice d'installation",
};

export const libraryFn = createServerFn({ method: "GET" })
  .validator(z.object({ brand: z.string().max(40).optional(), kind: z.string().max(20).optional(), page: z.number().int().min(1).optional(), q: z.string().max(80).optional() }))
  .handler(async ({ data }) => {
    const u = await requireUser();
    const tier = u.company_id
      ? await first<{ position: number }>("SELECT t.position FROM companies c JOIN tiers t ON t.slug = c.tier WHERE c.id = ?", u.company_id)
      : null;
    const uploaded = await all<{ id: number; product_id: number | null; brand: string | null; kind: string; title: string; url: string | null; filename: string | null; size: number | null; created_at: string }>(
      `SELECT d.id, d.product_id, d.brand, d.kind, d.title, d.url, d.filename, d.size, d.created_at FROM documents d
       JOIN tiers t ON t.slug = d.min_tier WHERE t.position <= ? ORDER BY d.id DESC`,
      isStaff(u.role) ? 99 : (tier?.position ?? 1),
    );
    type Doc = { key: string; kind: string; title: string; brand: string; product: { slug: string; name: string } | null; href: string; external: boolean; size: number | null };
    const docs: Doc[] = uploaded.map((d) => {
      const p = d.product_id ? productById(d.product_id) : null;
      return {
        brand: d.brand ?? p?.brand ?? "GLAM",
        external: Boolean(d.url),
        href: d.url ?? `/pro/api/fichier/doc-${d.id}`,
        key: `d${d.id}`,
        kind: d.kind,
        product: p ? { name: p.name, slug: p.slug } : null,
        size: d.size,
        title: d.title,
      };
    });
    for (const p of products) {
      const href = p.fiche.pdf;
      if (!href) continue;
      docs.push({
        brand: p.brand,
        external: href.startsWith("http"),
        href,
        key: `f${p.id}`,
        kind: "fiche",
        product: { name: p.name, slug: p.slug },
        size: null,
        title: `${p.name}${p.ref ? ` (réf. ${p.ref})` : ""}`,
      });
    }
    docs.push({
      brand: "Iris Cristal",
      external: true,
      href: "https://iriscristal.com/wp-content/uploads/2025/09/2025_General_contemporary_catalogue.pdf",
      key: "iris-cat",
      kind: "catalogue",
      product: null,
      size: null,
      title: "Catalogue général contemporain 2025",
    });
    let list = docs;
    const counts = new Map<string, number>();
    for (const d of list) counts.set(d.kind, (counts.get(d.kind) ?? 0) + 1);
    if (data.kind) list = list.filter((d) => d.kind === data.kind);
    if (data.brand) list = list.filter((d) => normText(d.brand) === normText(data.brand ?? ""));
    if (data.q?.trim()) {
      const w = normText(data.q.trim()).split(/\s+/);
      list = list.filter((d) => {
        const h = normText(`${d.title} ${d.brand} ${d.product?.name ?? ""}`);
        return w.every((x) => h.includes(x));
      });
    }
    const pages = Math.max(1, Math.ceil(list.length / 40));
    const page = Math.min(data.page ?? 1, pages);
    return {
      brands: [...new Set(docs.map((d) => d.brand))].sort(),
      count: list.length,
      items: list.slice((page - 1) * 40, page * 40),
      kinds: Object.entries(DOC_KINDS).map(([k, label]) => ({ count: counts.get(k) ?? 0, key: k, label })),
      page,
      pages,
    };
  });

/* ---------- services ---------- */

export const serviceRequestFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      kind: z.enum(Object.keys(SERVICE_KINDS) as [keyof typeof SERVICE_KINDS]),
      message: text(3000).min(5, "Décrivez votre besoin en quelques mots."),
      preferred_date: text(40).optional(),
      productId: id.optional(),
      projectId: id.optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireCompanyUser();
    if (data.projectId) await ownProject(data.projectId, u.company_id);
    const r = await run(
      "INSERT INTO service_requests (company_id, user_id, project_id, product_id, kind, message, preferred_date) VALUES (?, ?, ?, ?, ?, ?, ?)",
      u.company_id,
      u.id,
      data.projectId ?? null,
      data.productId ?? null,
      data.kind,
      data.message,
      clean(data.preferred_date),
    );
    const company = await first<{ name: string }>("SELECT name FROM companies WHERE id = ?", u.company_id);
    await notify({ admin: true }, `${SERVICE_KINDS[data.kind]}`, `${company?.name ?? ""} · ${u.first_name} ${u.last_name}`, `/pro/admin/demandes#d${r.id}`);
    return { id: r.id };
  });

export const SERVICE_STATUS: Record<string, string> = { en_cours: "En cours", nouvelle: "Reçue", traitee: "Traitée" };

export const servicesFn = createServerFn({ method: "GET" }).handler(async () => {
  const u = await requireCompanyUser();
  const [requests, projects] = await Promise.all([
    all<{ id: number; kind: string; message: string; preferred_date: string | null; status: string; admin_reply: string | null; created_at: string; project: string | null }>(
      `SELECT r.id, r.kind, r.message, r.preferred_date, r.status, r.admin_reply, r.created_at, p.name AS project
       FROM service_requests r LEFT JOIN projects p ON p.id = r.project_id WHERE r.company_id = ? ORDER BY r.id DESC`,
      u.company_id,
    ),
    all<{ id: number; name: string }>("SELECT id, name FROM projects WHERE company_id = ? AND status != 'archive' ORDER BY updated_at DESC", u.company_id),
  ]);
  return { projects, requests };
});

/* ---------- notifications, conditions ---------- */

export const notificationsFn = createServerFn({ method: "GET" }).handler(async () => {
  const u = await requireUser();
  return isStaff(u.role)
    ? all<{ id: number; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }>(
        "SELECT id, title, body, link, read_at, created_at FROM notifications WHERE for_admin = 1 OR user_id = ? ORDER BY id DESC LIMIT 100",
        u.id,
      )
    : all<{ id: number; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }>(
        "SELECT id, title, body, link, read_at, created_at FROM notifications WHERE for_admin = 0 AND (company_id = ? OR user_id = ?) ORDER BY id DESC LIMIT 100",
        u.company_id ?? -1,
        u.id,
      );
});

export const readNotificationsFn = createServerFn({ method: "POST" }).handler(async () => {
  assertSameOrigin();
  const u = await requireUser();
  if (isStaff(u.role))
    await run("UPDATE notifications SET read_at = datetime('now') WHERE read_at IS NULL AND (for_admin = 1 OR user_id = ?)", u.id);
  else
    await run(
      "UPDATE notifications SET read_at = datetime('now') WHERE read_at IS NULL AND for_admin = 0 AND (company_id = ? OR user_id = ?)",
      u.company_id ?? -1,
      u.id,
    );
  return { ok: true };
});

export const conditionsFn = createServerFn({ method: "GET" }).handler(async () => {
  const u = await requireCompanyUser();
  const [company, tiers, offers] = await Promise.all([
    first<{ tier: string; discount_pct: number | null; payment_terms: string | null; terms_note: string | null }>(
      "SELECT tier, discount_pct, payment_terms, terms_note FROM companies WHERE id = ?",
      u.company_id,
    ),
    all<{ slug: string; name: string; position: number; discount_pct: number | null; payment_terms: string | null; perks: string | null }>(
      "SELECT slug, name, position, discount_pct, payment_terms, perks FROM tiers ORDER BY position",
    ),
    all<{ id: number; title: string; body: string | null; ends_at: string | null; min_tier: string }>(
      `SELECT o.id, o.title, o.body, o.ends_at, o.min_tier FROM offers o JOIN tiers mt ON mt.slug = o.min_tier
       JOIN companies c ON c.id = ? JOIN tiers ct ON ct.slug = c.tier
       WHERE o.active = 1 AND ct.position >= mt.position AND (o.ends_at IS NULL OR o.ends_at >= date('now')) ORDER BY o.id DESC`,
      u.company_id,
    ),
  ]);
  const mine = tiers.find((t) => t.slug === company?.tier) ?? tiers[0];
  return {
    discount: company?.discount_pct ?? mine?.discount_pct ?? null,
    note: company?.terms_note ?? null,
    offers,
    payment: company?.payment_terms ?? mine?.payment_terms ?? null,
    tier: mine,
    // Other levels are shown by name and services only: their rates stay private.
    tiers: tiers.map((t) => ({ name: t.name, perks: t.perks, position: t.position, slug: t.slug })),
  };
});


export const projectChoicesFn = createServerFn({ method: "GET" }).handler(async () => {
  const u = await requireUser();
  if (!u.company_id) return [];
  const projects = await all<{ id: number; name: string }>(
    "SELECT id, name FROM projects WHERE company_id = ? AND status != 'archive' ORDER BY updated_at DESC",
    u.company_id,
  );
  if (!projects.length) return [];
  const spaces = await all<{ id: number; project_id: number; name: string }>(
    `SELECT id, project_id, name FROM project_spaces WHERE project_id IN (${projects.map(() => "?").join(",")}) ORDER BY position, id`,
    ...projects.map((p) => p.id),
  );
  return projects.map((p) => ({ ...p, spaces: spaces.filter((s) => s.project_id === p.id).map((s) => ({ id: s.id, name: s.name })) }));
});
