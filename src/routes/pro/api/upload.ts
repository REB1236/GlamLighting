import { createFileRoute } from "@tanstack/react-router";

import { productById } from "@/lib/catalog.server";
import { tokenFromRequest, userFromToken } from "@/lib/pro/auth.server";
import { first, run, storage } from "@/lib/pro/db.server";
import { can } from "@/lib/pro/perms";

const MAX = 25 * 1024 * 1024;
const ALLOWED = /\.(pdf|dwg|dxf|rvt|rfa|ifc|ies|ldt|zip|jpe?g|png|webp|heic|docx?|xlsx?|skp|3dm|mp4|webm|avif)$/i;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" }, status });
}

export const Route = createFileRoute("/pro/api/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: "Requête refusée." }, 403);
        const user = await userFromToken(tokenFromRequest(request));
        if (!user || user.status !== "active") return json({ error: "Veuillez vous connecter." }, 401);
        const form = await request.formData();
        const file = form.get("file");
        const purpose = String(form.get("purpose") ?? "");
        if (!(file instanceof File)) return json({ error: "Aucun fichier." }, 400);
        if (file.size > MAX) return json({ error: "Fichier trop lourd (25 Mo maximum)." }, 400);
        if (!ALLOWED.test(file.name)) return json({ error: "Format non accepté." }, 400);
        const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-120);
        const key = `${purpose}/${crypto.randomUUID()}-${safe}`;

        if (purpose === "journal") {
          if (user.role !== "admin") return json({ error: "Accès refusé." }, 403);
          if (!/\.(jpe?g|png|webp|avif|mp4|webm)$/i.test(file.name))
            return json({ error: "Formats acceptés : JPG, PNG, WebP, AVIF, MP4, WebM." }, 400);
          await storage().put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
          const m = await run("INSERT INTO journal_media (r2_key, filename, mime, size) VALUES (?, ?, ?, ?)", key, file.name, file.type || null, file.size);
          return json({ id: m.id, ok: true, url: `/journal/media/${m.id}` });
        }

        if (purpose === "plan" || purpose === "inspiration") {
          const projectId = Number(form.get("projectId"));
          const p = await first<{ id: number }>("SELECT id FROM projects WHERE id = ? AND company_id = ?", projectId, user.company_id ?? -1);
          if (!p) return json({ error: "Projet introuvable." }, 404);
          if (purpose === "inspiration" && !/\.(jpe?g|png|webp|heic)$/i.test(file.name))
            return json({ error: "Les photos d'inspiration doivent être des images." }, 400);
          await storage().put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
          await run(
            "INSERT INTO files (owner_company_id, project_id, kind, r2_key, filename, mime, size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            user.company_id,
            p.id,
            purpose,
            key,
            file.name,
            file.type || null,
            file.size,
            user.id,
          );
          await run("UPDATE projects SET updated_at = datetime('now') WHERE id = ?", p.id);
          return json({ ok: true });
        }

        if (purpose === "quote") {
          if (!can(user.role, "devis", "edit")) return json({ error: "Accès refusé." }, 403);
          const quoteId = Number(form.get("quoteId"));
          const q = await first<{ id: number; company_id: number }>("SELECT id, company_id FROM quotes WHERE id = ?", quoteId);
          if (!q) return json({ error: "Devis introuvable." }, 404);
          await storage().put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
          await run(
            "INSERT INTO files (owner_company_id, quote_id, kind, r2_key, filename, mime, size, uploaded_by) VALUES (?, ?, 'quote', ?, ?, ?, ?, ?)",
            q.company_id,
            q.id,
            key,
            file.name,
            file.type || null,
            file.size,
            user.id,
          );
          return json({ ok: true });
        }

        if (purpose === "document") {
          if (user.role !== "admin") return json({ error: "Accès refusé." }, 403);
          const kind = String(form.get("kind") ?? "fiche");
          const tier = String(form.get("min_tier") ?? "partner");
          const title = String(form.get("title") ?? "").trim().slice(0, 160) || file.name;
          const ref = String(form.get("productRef") ?? "").trim().toLowerCase();
          const { products } = await import("@/lib/catalog.server");
          const product = ref ? (products.find((x) => x.ref.toLowerCase() === ref || String(x.id) === ref) ?? null) : null;
          if (!["fiche", "dwg", "bim", "ies", "notice", "certification", "catalogue"].includes(kind)) return json({ error: "Type invalide." }, 400);
          if (!["partner", "premium", "signature"].includes(tier)) return json({ error: "Niveau invalide." }, 400);
          await storage().put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
          await run(
            "INSERT INTO documents (product_id, brand, kind, title, r2_key, filename, size, min_tier) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            product?.id ?? null,
            String(form.get("brand") ?? "").trim() || (product ? productById(product.id)?.brand ?? null : null),
            kind,
            title,
            key,
            file.name,
            file.size,
            tier,
          );
          return json({ ok: true });
        }
        return json({ error: "Destination inconnue." }, 400);
      },
    },
  },
});
