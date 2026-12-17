import { createFileRoute } from "@tanstack/react-router";

import { companySettings } from "@/lib/admin/settings.server";
import { notify } from "@/lib/pro/auth.server";
import { all, first, run } from "@/lib/pro/db.server";
import { checkServices } from "@/lib/site/health.server";

/** Daily automations, called by Vercel Cron (see vercel.json). */
export const Route = createFileRoute("/pro/api/cron")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env.CRON_SECRET;
        if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Accès refusé.", { status: 401 });
        const today = new Date().toISOString().slice(0, 10);
        const last = await first<{ value: string }>("SELECT value FROM settings WHERE key = 'cron_last_run'");
        if (last?.value === today) return Response.json({ skipped: true });
        await run("INSERT INTO settings (key, value) VALUES ('cron_last_run', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", today);
        const s = await companySettings();
        let sent = 0;
        // Outside services: also keeps the Brevo key active (Brevo disables a key after 90 days without calls).
        const health = await checkServices();
        if (health.brevo === "refused" || health.brevo === "unreachable") {
          await notify({ admin: true }, "E-mails automatiques en panne", health.brevo === "refused" ? "Brevo refuse la clé BREVO_API_KEY (expirée ou supprimée). Créez-en une nouvelle et remplacez-la dans Vercel." : "Brevo ne répond pas ce matin. Si le problème dure, vérifiez le compte Brevo.", "/pro/admin/parametres");
          sent++;
        }
        if (health.claude === "refused") {
          await notify({ admin: true }, "Assistant IA indisponible", "La clé ANTHROPIC_API_KEY est refusée (expirée, supprimée ou crédit épuisé).", "/pro/admin/parametres");
          sent++;
        }
        if (s.autoFollowUpDays) {
          const quotes = await all<{ id: number; number: string; company: string }>(
            `SELECT q.id, q.number, c.name AS company FROM quotes q JOIN companies c ON c.id = q.company_id
             WHERE q.status = 'devis_envoye' AND date(q.updated_at) = date('now', ?)`,
            `-${s.autoFollowUpDays} days`,
          );
          for (const q of quotes) {
            await notify({ admin: true }, `Devis à relancer : ${q.number}`, `${q.company} n'a pas répondu depuis ${s.autoFollowUpDays} jours.`, `/pro/admin/devis/${q.id}`);
            sent++;
          }
        }
        const due = await all<{ contact_id: number; body: string; name: string | null; user_id: number | null; owner_id: number | null }>(
          `SELECT n.contact_id, n.body, n.user_id, c.owner_id, COALESCE(NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), c.company) AS name
           FROM contact_notes n JOIN contacts c ON c.id = n.contact_id WHERE n.done = 0 AND n.due_at = ?`,
          today,
        );
        for (const d of due) {
          const target = d.owner_id ?? d.user_id;
          await notify(target ? { user_id: target } : { admin: true }, `Relance du jour : ${d.name ?? "contact"}`, d.body.slice(0, 160), `/pro/admin/crm/${d.contact_id}`);
          sent++;
        }
        return Response.json({ sent });
      },
    },
  },
});
