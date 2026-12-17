import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Empty, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { askAssistantFn, insightsFn } from "@/lib/admin/insights.functions";

export const Route = createFileRoute("/pro/_espace/admin/ia")({
  loader: () => insightsFn(),
  head: () => ({ meta: [{ title: "AI Intelligence · Administration | GLAM lighting" }] }),
  component: Intelligence,
});

const TONE = { alert: "À traiter", idea: "Opportunité", watch: "À surveiller" } as const;

const EXAMPLES = [
  "Quelles marques me rapportent le plus de marge cette année ?",
  "Que dois-je commander en priorité ce mois-ci ?",
  "Comment évoluent mes ventes par rapport à l'an dernier ?",
  "Quels articles devrais-je mettre en promotion ?",
];

function Intelligence() {
  const d = Route.useLoaderData();
  const { act, busy, error } = useAction();
  const [q, setQ] = useState("");
  const [answers, setAnswers] = useState<{ q: string; a: string }[]>([]);

  async function ask(question: string) {
    const r = await act(() => askAssistantFn({ data: { question } }), { refresh: false });
    if (r) {
      setAnswers((x) => [{ a: r.answer, q: question }, ...x]);
      setQ("");
    }
  }

  return (
    <>
      <PageHead
        kicker="AI Intelligence"
        lead="Des analyses calculées à partir de vos ventes, de votre stock, de vos devis et de votre CRM, recalculées à chaque ouverture de la page. Les alertes de stock et les relances partent aussi toutes seules, chaque matin."
        title="Analyses et automatisations"
      />
      <section className="pro-panel ax-assistant">
        <h2 className="pro-h2">Poser une question</h2>
        {d.aiReady ? (
          <>
            <form
              className="ax-ask"
              onSubmit={(e) => {
                e.preventDefault();
                if (q.trim()) ask(q.trim());
              }}
            >
              <textarea onChange={(e) => setQ(e.target.value)} placeholder="Ex. Quels articles dorment en réserve et comment les écouler ?" rows={2} value={q} />
              <button className="pro-btn" disabled={busy || q.trim().length < 3} type="submit">
                {busy ? "Analyse…" : "Demander"}
              </button>
            </form>
            <div className="pro-chips">
              {EXAMPLES.map((x) => (
                <button disabled={busy} key={x} onClick={() => ask(x)} type="button">
                  {x}
                </button>
              ))}
            </div>
            {error ? <Notice tone="error">{error}</Notice> : null}
            {answers.map((x, i) => (
              <div className="ax-answer" key={i}>
                <p className="ax-answer-q">{x.q}</p>
                {x.a.split(/\n{2,}/).map((p, j) => (
                  <p key={j}>{p}</p>
                ))}
              </div>
            ))}
            <p className="pro-small pro-muted">L'assistant ne reçoit que des chiffres agrégés (ventes, stock, devis), jamais les noms, téléphones ou e-mails de vos clients.</p>
          </>
        ) : (
          <>
            <p>
              L'assistant répond en français à vos questions sur vos chiffres. Pour l'activer, une clé de l'API Claude (Anthropic) doit être ajoutée au projet Vercel, sous le nom <code>ANTHROPIC_API_KEY</code>.
            </p>
            <p className="pro-muted pro-small">
              Vercel › projet glam-lighting › Settings › Environment Variables. Ajoutez-la vous-même : ne la communiquez à personne, pas même dans une conversation. Les analyses ci-dessous fonctionnent déjà sans elle.
            </p>
          </>
        )}
      </section>

      {d.insights.length ? (
        <div className="ax-insights">
          {d.insights.map((i) => (
            <section className={`pro-panel ax-insight ax-insight-${i.tone}`} key={i.key}>
              <p className="ax-insight-tone">{TONE[i.tone]}</p>
              <h2 className="pro-h2">{i.title}</h2>
              <p className="pro-muted">{i.body}</p>
              {i.rows?.length ? (
                <ul className="pro-list">
                  {i.rows.map((r, j) => (
                    <li key={j}>
                      <span className="pro-list-main">{r.href ? <a href={r.href}>{r.label}</a> : <span className="pro-list-title">{r.label}</span>}</span>
                      <span className="pro-list-meta">{r.value}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {i.link ? (
                <a className="pro-link" href={i.link}>
                  {i.linkLabel ?? "Ouvrir"}
                </a>
              ) : null}
            </section>
          ))}
        </div>
      ) : (
        <Empty title="Rien à signaler pour l'instant">Les analyses apparaissent au fil des ventes, des mouvements de stock et des devis.</Empty>
      )}
    </>
  );
}
