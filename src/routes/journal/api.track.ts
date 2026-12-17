import { createFileRoute } from "@tanstack/react-router";

import { first, run } from "@/lib/pro/db.server";

const KINDS = new Set(["view", "product", "share", "inquiry"]);

/** Audience counters for journal articles, sent with navigator.sendBeacon. */
export const Route = createFileRoute("/journal/api/track")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && new URL(origin).host !== new URL(request.url).host) return new Response(null, { status: 403 });
        let body: { a?: unknown; k?: unknown; p?: unknown } = {};
        try {
          body = JSON.parse((await request.text()).slice(0, 500));
        } catch {
          return new Response(null, { status: 400 });
        }
        const articleId = Number(body.a);
        const kind = String(body.k ?? "");
        const productId = Number(body.p ?? 0) || 0;
        if (!Number.isInteger(articleId) || articleId <= 0 || !KINDS.has(kind) || productId < 0 || productId > 1e7)
          return new Response(null, { status: 400 });
        const exists = await first<{ id: number }>("SELECT id FROM journal_articles WHERE id = ?", articleId);
        if (!exists) return new Response(null, { status: 404 });
        await run(
          `INSERT INTO journal_events (article_id, day, kind, product_id, n) VALUES (?, date('now'), ?, ?, 1)
           ON CONFLICT(article_id, day, kind, product_id) DO UPDATE SET n = n + 1`,
          articleId,
          kind,
          kind === "product" ? productId : 0,
        );
        return new Response(null, { status: 204 });
      },
    },
  },
});
