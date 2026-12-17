import { createFileRoute } from "@tanstack/react-router";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";

import { tokenFromRequest, userFromToken } from "@/lib/pro/auth.server";
import { can } from "@/lib/pro/perms";

/** Gives the browser a short-lived permission to send a file straight to Vercel Blob (no 4.5 Mo limit). */
export const Route = createFileRoute("/pro/api/blob")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && new URL(origin).host !== new URL(request.url).host) return Response.json({ error: "Requête refusée." }, { status: 403 });
        let body: HandleUploadBody;
        try {
          body = (await request.json()) as HandleUploadBody;
        } catch {
          return Response.json({ error: "Requête invalide." }, { status: 400 });
        }
        try {
          const result = await handleUpload({
            body,
            onBeforeGenerateToken: async (pathname) => {
              const user = await userFromToken(tokenFromRequest(request));
              if (!user || user.status !== "active") throw new Error("Veuillez vous connecter.");
              if (pathname.startsWith("journal/")) {
                if (!can(user.role, "media", "edit")) throw new Error("Accès refusé.");
                return {
                  addRandomSuffix: false,
                  allowedContentTypes: ["image/jpeg", "image/png", "image/webp", "image/avif", "video/mp4", "video/webm"],
                  maximumSizeInBytes: 200 * 1024 * 1024,
                };
              }
              if (pathname.startsWith("document/")) {
                if (!can(user.role, "media", "edit")) throw new Error("Accès refusé.");
                return { addRandomSuffix: false, maximumSizeInBytes: 200 * 1024 * 1024 };
              }
              throw new Error("Destination inconnue.");
            },
            onUploadCompleted: async () => {
              /* the browser registers the file itself once the upload is done */
            },
            request,
          });
          return Response.json(result);
        } catch (e) {
          return Response.json({ error: e instanceof Error ? e.message : "Envoi impossible." }, { status: 400 });
        }
      },
    },
  },
});
