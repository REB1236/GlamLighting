import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, currentUser } from "../pro/auth.server";
import { ProError, run } from "../pro/db.server";
import { articlePage, categoryPage, dossierPage, magazineHome } from "./journal.server";
import { isStaff } from "@/lib/pro/perms";
import { seoContent } from "../site/live.server";

const slug = z.string().trim().min(1).max(120);

export const journalHomeFn = createServerFn({ method: "GET" }).handler(async () => ({ ...(await magazineHome()), seo: seoContent().journal ?? null }));

export const journalCategoryFn = createServerFn({ method: "GET" })
  .validator(z.object({ page: z.number().int().min(1).max(500).optional(), slug }))
  .handler(({ data }) => categoryPage(data.slug, data.page ?? 1));

export const journalDossierFn = createServerFn({ method: "GET" })
  .validator(z.object({ slug }))
  .handler(({ data }) => dossierPage(data.slug));

export const journalArticleFn = createServerFn({ method: "GET" })
  .validator(z.object({ preview: z.boolean().optional(), slug }))
  .handler(async ({ data }) => {
    let preview = false;
    if (data.preview) {
      const u = await currentUser();
      preview = isStaff(u?.role) && u?.status === "active";
    }
    return articlePage(data.slug, preview);
  });

export const subscribeFn = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().trim().toLowerCase().email("Adresse e-mail invalide.").max(160), source: z.string().max(120).optional() }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    if (!data.email) throw new ProError("Adresse e-mail invalide.");
    await run(
      `INSERT INTO newsletter_subscribers (email, source) VALUES (?, ?)
       ON CONFLICT(email) DO NOTHING`, // an address that unsubscribed stays unsubscribed: only the team can add it back
      data.email,
      data.source ?? null,
    );
    return { ok: true };
  });
