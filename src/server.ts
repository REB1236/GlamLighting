import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { GONE, legacyRedirect } from "./lib/legacy-redirects.server";
import { applySecurityHeaders } from "./lib/security-headers.server";
import { ensureLive } from "./lib/site/live.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

/** Page shown for addresses of the old site that no longer exist (HTTP 410). */
const GONE_PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Page retirée | GLAM lighting</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f6f2eb;color:#1c1a17;font:300 17px/1.6 Jost,system-ui,sans-serif;text-align:center;padding:24px}h1{font:300 2.2rem/1.2 'Cormorant Garamond',Georgia,serif;margin:0 0 .6em}a{color:#1c1a17;margin:0 .6em;text-underline-offset:4px}p{max-width:34em;margin:0 auto 1.6em}</style></head><body><main><h1>Cette page n'existe plus</h1><p>Elle appartenait à l'ancien site de GLAM lighting. Notre catalogue et nos marques sont à retrouver sur le nouveau site.</p><nav><a href="/">Accueil</a><a href="/marques">Marques</a><a href="/categories">Catégories</a><a href="/recherche">Recherche</a><a href="/contact">Contact</a></nav></main></body></html>`;

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      await ensureLive();
      if (request.method === "GET" || request.method === "HEAD") {
        const url = new URL(request.url);
        // One public address: the Vercel address of the site sends visitors and Google to the domain.
        if (url.hostname === "glam-lighting.vercel.app")
          return applySecurityHeaders(new Response(null, { headers: { Location: `https://glamlighting.ma${url.pathname}${url.search}` }, status: 301 }));
        const to = await legacyRedirect(url);
        if (to === GONE)
          return applySecurityHeaders(
            new Response(request.method === "HEAD" ? null : GONE_PAGE, {
              headers: { "cache-control": "public, max-age=86400", "content-type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" },
              status: 410,
            }),
          );
        if (to) return applySecurityHeaders(new Response(null, { headers: { Location: to }, status: 301 }));
      }
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const out = applySecurityHeaders(await normalizeCatastrophicSsrResponse(response));
      // Preview copies of the site stay out of search engines.
      if (new URL(request.url).hostname.endsWith(".vercel.app")) out.headers.set("X-Robots-Tag", "noindex");
      return out;
    } catch (error) {
      console.error(error);
      return applySecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
