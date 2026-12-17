import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { products } from "../catalog.server";
import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, first, ProError, run, storage } from "../pro/db.server";

const id = z.number().int().positive();

/** Whether the browser can send files straight to the storage (Vercel Blob) instead of through the site. */
export const uploadModeFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("media");
  return { direct: Boolean(process.env.BLOB_READ_WRITE_TOKEN) };
});

export const mediaLibraryFn = createServerFn({ method: "GET" })
  .validator(z.object({ kind: z.enum(["all", "image", "video"]).optional(), q: z.string().max(80).optional() }))
  .handler(async ({ data }) => {
    const me = await requireStaff("media");
    const rows = await all<{ id: number; filename: string; mime: string | null; size: number | null; created_at: string }>(
      "SELECT id, filename, mime, size, created_at FROM journal_media ORDER BY id DESC LIMIT 1000",
    );
    const [articles, overrides, content] = await Promise.all([
      all<{ title: string; text: string }>("SELECT title, COALESCE(cover,'') || ' ' || COALESCE(og_image,'') || ' ' || body AS text FROM journal_articles"),
      all<{ data: string | null }>("SELECT data FROM product_overrides"),
      all<{ key: string; value: string }>("SELECT key, value FROM site_content"),
    ]);
    const haystacks = [
      ...articles.map((a) => ({ text: a.text, where: `Article « ${a.title} »` })),
      ...overrides.map((o) => ({ text: o.data ?? "", where: "Fiche produit" })),
      ...content.map((c) => ({ text: c.value, where: c.key === "home" ? "Page d'accueil" : c.key === "brands" ? "Pages marques" : "Site" })),
    ];
    const q = (data.q ?? "").toLowerCase();
    const kind = data.kind ?? "all";
    const list = rows
      .filter((r) => (kind === "all" ? true : (r.mime ?? "").startsWith(kind)))
      .filter((r) => !q || r.filename.toLowerCase().includes(q))
      .map((r) => {
        const url = `/journal/media/${r.id}`;
        const re = new RegExp(`${url.replace(/\//g, "\\/")}(?!\\d)`);
        const used = [...new Set(haystacks.filter((h) => re.test(h.text)).map((h) => h.where))];
        return { ...r, url, used };
      });
    const totalSize = rows.reduce((a, r) => a + (r.size ?? 0), 0);
    return { canEdit: me.role === "admin", count: rows.length, list, productPhotos: products.reduce((a, p) => a + p.images.length, 0), totalSize };
  });

export const registerMediaFn = createServerFn({ method: "POST" })
  .validator(z.object({ filename: z.string().max(200), key: z.string().max(300), mime: z.string().max(80).optional(), size: z.number().int().min(0) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("media", "edit");
    if (!/^journal\/[\w.\-]+$/.test(data.key)) throw new ProError("Fichier invalide.");
    const store = storage();
    if (store.publicUrl && !(await store.publicUrl(data.key))) throw new ProError("Le fichier n'est pas arrivé, réessayez.");
    const r = await run("INSERT INTO journal_media (r2_key, filename, mime, size) VALUES (?, ?, ?, ?)", data.key, data.filename, data.mime ?? null, data.size);
    await audit(me, "media", "Média ajouté", data.filename);
    return { id: r.id, url: `/journal/media/${r.id}` };
  });

export const registerDocumentFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      brand: z.string().max(80).optional(),
      filename: z.string().max(200),
      key: z.string().max(300),
      kind: z.enum(["fiche", "dwg", "bim", "ies", "notice", "certification", "catalogue"]),
      min_tier: z.enum(["partner", "premium", "signature"]),
      productRef: z.string().max(80).optional(),
      size: z.number().int().min(0),
      title: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("media", "edit");
    if (!/^document\/[\w.\-]+$/.test(data.key)) throw new ProError("Fichier invalide.");
    const store = storage();
    if (store.publicUrl && !(await store.publicUrl(data.key))) throw new ProError("Le fichier n'est pas arrivé, réessayez.");
    const ref = (data.productRef ?? "").trim().toLowerCase();
    const product = ref ? (products.find((x) => x.ref.toLowerCase() === ref || String(x.id) === ref) ?? null) : null;
    await run(
      "INSERT INTO documents (product_id, brand, kind, title, r2_key, filename, size, min_tier) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      product?.id ?? null,
      data.brand?.trim() || product?.brand || null,
      data.kind,
      data.title?.trim() || data.filename,
      data.key,
      data.filename,
      data.size,
      data.min_tier,
    );
    await audit(me, "media", "Document ajouté", data.title || data.filename);
    return { ok: true };
  });

export const deleteMediaFn = createServerFn({ method: "POST" })
  .validator(z.object({ force: z.boolean().optional(), id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("media", "edit");
    const m = await first<{ r2_key: string; filename: string }>("SELECT r2_key, filename FROM journal_media WHERE id = ?", data.id);
    if (!m) throw new ProError("Média introuvable.", "notfound");
    const url = `/journal/media/${data.id}`;
    if (!data.force) {
      const like = `%${url}%`;
      const used = await first<{ n: number }>(
        `SELECT (SELECT COUNT(*) FROM journal_articles WHERE body LIKE ? OR cover LIKE ? OR og_image LIKE ?) +
                (SELECT COUNT(*) FROM product_overrides WHERE data LIKE ?) + (SELECT COUNT(*) FROM site_content WHERE value LIKE ?) AS n`,
        like, like, like, like, like,
      );
      if (used?.n) throw new ProError("Ce média est utilisé sur le site. Remplacez-le d'abord là où il apparaît.");
    }
    await storage().delete(m.r2_key);
    await run("DELETE FROM journal_media WHERE id = ?", data.id);
    await audit(me, "media", "Média supprimé", m.filename);
    return { ok: true };
  });
