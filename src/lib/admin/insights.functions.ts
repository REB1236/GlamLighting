import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { audit, assertSameOrigin, requireStaff } from "../pro/auth.server";
import { ProError } from "../pro/db.server";
import { businessSnapshot, computeInsights } from "./insights.server";

const MODEL = () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

export const insightsFn = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireStaff("ai");
  return { aiReady: Boolean(process.env.ANTHROPIC_API_KEY), canEdit: me.role === "admin", insights: await computeInsights(me.role) };
});

export const askAssistantFn = createServerFn({ method: "POST" })
  .validator(z.object({ question: z.string().trim().min(3, "Posez votre question.").max(1000) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("ai");
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) throw new ProError("L'assistant n'est pas encore activé : ajoutez la clé ANTHROPIC_API_KEY dans les réglages du projet Vercel.", "unavailable");
    const snapshot = await businessSnapshot(me.role);
    const insights = (await computeInsights(me.role)).map((i) => ({ title: i.title, rows: i.rows?.slice(0, 8) }));
    const system =
      "Tu es l'analyste de GLAM lighting, showroom de luminaires haut de gamme à Rabat (marques Masiero, Il Pezzo Mancante, Slamp, Iris Cristal, Eglo). " +
      "Tu réponds en français, de façon courte et concrète, au gérant ou à la direction. " +
      "Tu t'appuies uniquement sur les données fournies (chiffres en MAD TTC sauf mention contraire, TVA 20 %). " +
      "Si une donnée manque, dis-le clairement et indique quoi saisir dans le back-office ; n'invente jamais de chiffre ni de fait. " +
      "Termine, quand c'est utile, par deux ou trois actions précises.";
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      body: JSON.stringify({
        max_tokens: 1200,
        messages: [
          {
            content: `Données du back-office (JSON) :\n${JSON.stringify({ analyses: insights, ...snapshot })}\n\nQuestion : ${data.question}`,
            role: "user",
          },
        ],
        model: MODEL(),
        system,
      }),
      headers: { "anthropic-version": "2023-06-01", "content-type": "application/json", "x-api-key": key },
      method: "POST",
    });
    if (!r.ok) {
      const detail = await r.text().catch(() => "");
      console.error("[assistant]", r.status, detail.slice(0, 300));
      throw new ProError(r.status === 401 ? "La clé de l'assistant est refusée : vérifiez ANTHROPIC_API_KEY dans Vercel." : "L'assistant ne répond pas pour le moment. Réessayez dans un instant.", "unavailable");
    }
    const j = (await r.json()) as { content?: { type: string; text?: string }[] };
    const text = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
    await audit(me, "ai", "Question à l'assistant", data.question.slice(0, 200));
    return { answer: text || "Pas de réponse." };
  });
