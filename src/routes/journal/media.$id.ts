import { createFileRoute } from "@tanstack/react-router";

import { mimeFor } from "@/lib/file-types";
import { first, storage } from "@/lib/pro/db.server";

/** Photographs and videos uploaded from the back-office (public). */
export const Route = createFileRoute("/journal/media/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const m = await first<{ r2_key: string; mime: string | null }>("SELECT r2_key, mime FROM journal_media WHERE id = ?", Number(params.id));
        if (!m || !m.r2_key.startsWith("journal/")) return new Response("Introuvable.", { status: 404 });
        const store = storage();
        const direct = store.publicUrl ? await store.publicUrl(m.r2_key) : null;
        if (direct)
          return new Response(null, {
            headers: { "CDN-Cache-Control": "public, max-age=86400", "Cache-Control": "public, max-age=3600", Location: direct },
            status: 302,
          });
        const obj = await store.get(m.r2_key);
        if (!obj) return new Response("Introuvable.", { status: 404 });
        return new Response(obj.body, {
          headers: {
            "CDN-Cache-Control": "public, max-age=31536000, immutable",
            "Cache-Control": "public, max-age=31536000, immutable",
            "Content-Length": String(obj.size),
            "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'",
            "Content-Type": mimeFor(m.r2_key),
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
    },
  },
});
