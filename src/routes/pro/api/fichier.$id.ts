import { createFileRoute } from "@tanstack/react-router";

import { tokenFromRequest, userFromToken } from "@/lib/pro/auth.server";
import { first, storage } from "@/lib/pro/db.server";
import { isStaff } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/api/fichier/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const user = await userFromToken(tokenFromRequest(request));
        if (!user || user.status !== "active") return new Response("Connexion requise.", { status: 401 });
        const admin = isStaff(user.role);
        let key: string | null = null;
        let name = "fichier";
        if (params.id.startsWith("doc-")) {
          const d = await first<{ r2_key: string | null; filename: string | null; position: number }>(
            "SELECT d.r2_key, d.filename, t.position FROM documents d JOIN tiers t ON t.slug = d.min_tier WHERE d.id = ?",
            Number(params.id.slice(4)),
          );
          const mine = await first<{ position: number }>(
            "SELECT t.position FROM companies c JOIN tiers t ON t.slug = c.tier WHERE c.id = ?",
            user.company_id ?? -1,
          );
          if (d && (admin || (mine?.position ?? 1) >= d.position)) {
            key = d.r2_key;
            name = d.filename ?? name;
          }
        } else {
          const f = await first<{ r2_key: string; filename: string; owner_company_id: number | null }>(
            "SELECT r2_key, filename, owner_company_id FROM files WHERE id = ?",
            Number(params.id),
          );
          if (f && (admin || f.owner_company_id === user.company_id)) {
            key = f.r2_key;
            name = f.filename;
          }
        }
        if (!key) return new Response("Fichier introuvable.", { status: 404 });
        const store = storage();
        const obj = await store.get(key);
        if (!obj) return new Response("Fichier introuvable.", { status: 404 });
        // Large files are handed over by the file storage itself (a function response is capped at about 4.5 Mo).
        if (obj.size > 4_000_000 && store.publicUrl) {
          const direct = await store.publicUrl(key);
          if (direct) {
            await obj.body.cancel().catch(() => undefined);
            return new Response(null, { headers: { "Cache-Control": "private, no-store", Location: `${direct}?download=1` }, status: 302 });
          }
        }
        const inline = /\.(pdf|jpe?g|png|webp)$/i.test(name);
        return new Response(obj.body as unknown as ReadableStream, {
          headers: {
            "Cache-Control": "private, max-age=300",
            "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`,
            "Content-Type": obj.httpMetadata?.contentType ?? "application/octet-stream",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
    },
  },
});
