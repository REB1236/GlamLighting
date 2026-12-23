import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { mad, pct } from "@/components/glam/admin-ui";
import { fmtDate, formValues, Notice, PageHead, Pager, useAction } from "@/components/glam/pro-ui";
import { LevelBadge } from "@/components/glam/score-ui";
import { LEVEL_ACTION, type ScoreRules, type Steps } from "@/lib/admin/score";
import { saveScoreRulesFn, scoreListFn } from "@/lib/admin/score.functions";

export const Route = createFileRoute("/pro/_espace/admin/score")({
  validateSearch: z.object({
    etat: z.enum(["actifs", "dormants"]).optional().catch(undefined),
    niveau: z.enum(["A", "B", "C", "D"]).optional().catch(undefined),
    page: z.coerce.number().int().min(1).optional().catch(undefined),
    q: z.coerce.string().max(80).optional().catch(undefined),
    suivi: z.enum(["oui", "non"]).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => scoreListFn({ data: { ...deps, q: deps.q || undefined } }),
  head: () => ({ meta: [{ title: "Score clients | GLAM lighting" }] }),
  component: ScorePage,
});

function ScorePage() {
  const d = Route.useLoaderData();
  const sp = Route.useSearch();
  const href = (page: number) => `?${new URLSearchParams(Object.entries({ ...sp, page: String(page) }).filter(([, v]) => v) as [string, string][])}`;
  return (
    <>
      <PageHead
        kicker="Clients"
        lead="Une note sur 100 pour chaque client qui a déjà acheté, calculée sur ses achats. Les clients internes, les clients sensibles et les prospects sans achat n'ont pas de note."
        title="Score clients"
      />
      <div className="pro-table-wrap">
        <table className="pro-table">
          <thead>
            <tr>
              <th>Niveau</th>
              <th className="num">Clients</th>
              <th className="num">Dont actifs (12 mois)</th>
              <th className="num">CA généré</th>
              <th className="num">Part du CA</th>
              <th>À faire</th>
            </tr>
          </thead>
          <tbody>
            {d.levels.map((l) => (
              <tr key={l.level}>
                <td>
                  <a href={`?niveau=${l.level}`}>
                    <LevelBadge level={l.level} />
                  </a>
                </td>
                <td className="num">{l.n}</td>
                <td className="num">{l.active}</td>
                <td className="num">{mad(l.value)}</td>
                <td className="num">{pct(l.share)}</td>
                <td>{LEVEL_ACTION[l.level]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="pro-panel" style={{ marginTop: "1.5rem" }}>
        <form key={JSON.stringify(sp)} method="get" style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "end", marginBottom: "1rem" }}>
          <label className="pro-field">
            <span className="pro-label">Recherche</span>
            <input defaultValue={sp.q ?? ""} name="q" placeholder="Nom, société, téléphone…" />
          </label>
          <label className="pro-field">
            <span className="pro-label">Niveau</span>
            <select defaultValue={sp.niveau ?? ""} name="niveau">
              <option value="">Tous</option>
              {["A", "B", "C", "D"].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label className="pro-field">
            <span className="pro-label">Achats</span>
            <select defaultValue={sp.etat ?? ""} name="etat">
              <option value="">Tous</option>
              <option value="actifs">Achat dans les 12 mois</option>
              <option value="dormants">Rien depuis 12 mois</option>
            </select>
          </label>
          <label className="pro-field">
            <span className="pro-label">Suivi</span>
            <select defaultValue={sp.suivi ?? ""} name="suivi">
              <option value="">Tous</option>
              <option value="oui">Suivi par quelqu'un</option>
              <option value="non">Suivi par personne</option>
            </select>
          </label>
          <button className="pro-btn-line" type="submit">
            Filtrer
          </button>
        </form>
        <p className="pro-hint">{d.total} client(s)</p>
        {d.rows.length ? (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th className="num">Note</th>
                  <th className="num">CA généré</th>
                  <th className="num">Visites</th>
                  <th>Dernier achat</th>
                  <th>Suivi par</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link params={{ id: String(r.id) }} to="/pro/admin/crm/$id">
                        {r.name}
                      </Link>
                    </td>
                    <td className="num">
                      <LevelBadge level={r.level} score={r.score} />
                    </td>
                    <td className="num">{mad(r.total)}</td>
                    <td className="num">{r.visits}</td>
                    <td>{fmtDate(r.last_at)}</td>
                    <td>{r.queue_owner ?? r.owner ?? "Personne"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="pro-muted">Aucun client ne correspond.</p>
        )}
        <Pager page={d.page} pages={d.pages} to={href} />
      </section>
      {d.manager ? <Rules key={JSON.stringify(d.rules)} rules={d.rules} /> : null}
    </>
  );
}

const FIELD = { width: "7.5rem" };

function Num({ name, value, label }: { name: string; value: number; label: string }) {
  return <input aria-label={label} defaultValue={value} inputMode="numeric" min={0} name={name} required style={FIELD} type="number" />;
}

function StepRows({ id, title, unit, steps }: { id: string; title: string; unit: (n: ReactNodeLike) => ReactNodeLike; steps: Steps }) {
  return (
    <>
      {steps.map(([v, p], i) => (
        <tr key={`${id}${i}`}>
          <td>{i ? "" : title}</td>
          <td>{unit(<Num label={`${title}, palier ${i + 1}`} name={`${id}_v${i}`} value={v} />)}</td>
          <td className="num">
            <Num label={`${title}, points du palier ${i + 1}`} name={`${id}_p${i}`} value={p} />
          </td>
        </tr>
      ))}
    </>
  );
}

type ReactNodeLike = import("react").ReactNode;

/** The rules, open to the manager: a change applies to every client at once. */
function Rules({ rules }: { rules: ScoreRules }) {
  const { act, busy, error } = useAction();
  const [ok, setOk] = useState<string | null>(null);

  function read(form: HTMLFormElement): ScoreRules {
    const v = formValues(form);
    const n = (k: string) => Number(v[k] || 0);
    const steps = (id: string, s: Steps): Steps => s.map((_, i) => [n(`${id}_v${i}`), n(`${id}_p${i}`)]);
    return {
      amount: steps("amount", rules.amount),
      kind: { particulier: n("k_part"), prescripteur: n("k_presc"), societe: n("k_soc") },
      levels: { A: n("l_a"), B: n("l_b"), C: n("l_c") },
      phone: n("phone"),
      recency: steps("recency", rules.recency),
      recencyElse: n("recency_else"),
      visits: steps("visits", rules.visits),
    };
  }

  return (
    <details className="pro-panel" style={{ marginTop: "1.5rem" }}>
      <summary style={{ cursor: "pointer" }}>Changer les règles du score</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setOk(null);
          const next = read(e.currentTarget);
          void act(() => saveScoreRulesFn({ data: { rules: next } })).then((r) => r && setOk("Règles enregistrées : toutes les notes sont recalculées."));
        }}
        style={{ marginTop: "1rem" }}
      >
        <p className="pro-hint">Les points maximum des cinq critères doivent faire 100 au total. Le changement s'applique tout de suite à tous les clients.</p>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {ok ? <Notice tone="ok">{ok}</Notice> : null}
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Critère</th>
                <th>Palier</th>
                <th className="num">Points</th>
              </tr>
            </thead>
            <tbody>
              <StepRows id="amount" steps={rules.amount} title="Montant acheté" unit={(f) => <>À partir de {f} MAD</>} />
              <StepRows id="visits" steps={rules.visits} title="Fidélité" unit={(f) => <>À partir de {f} visite(s)</>} />
              <StepRows id="recency" steps={rules.recency} title="Dernier achat" unit={(f) => <>Il y a {f} mois au plus</>} />
              {(
                [
                  ["", "Plus ancien", "recency_else", rules.recencyElse],
                  ["Type de client", "Architecte, décorateur, promoteur, hôtel", "k_presc", rules.kind.prescripteur],
                  ["", "Société", "k_soc", rules.kind.societe],
                  ["", "Particulier", "k_part", rules.kind.particulier],
                  ["Joignable", "Téléphone connu", "phone", rules.phone],
                  ["Niveaux", "A à partir de (note)", "l_a", rules.levels.A],
                  ["", "B à partir de (note)", "l_b", rules.levels.B],
                  ["", "C à partir de (note)", "l_c", rules.levels.C],
                ] as [string, string, string, number][]
              ).map(([title, label, name, value]) => (
                <tr key={name}>
                  <td>{title}</td>
                  <td>{label}</td>
                  <td className="num">
                    <Num label={label} name={name} value={value} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "1rem" }}>
          <button className="pro-btn" disabled={busy} type="submit">
            Enregistrer les règles
          </button>
          <button
            className="pro-btn-line"
            disabled={busy}
            onClick={() => {
              setOk(null);
              void act(() => saveScoreRulesFn({ data: { rules: null } })).then((r) => r && setOk("Règles de départ remises."));
            }}
            type="button"
          >
            Remettre les règles de départ
          </button>
        </div>
      </form>
    </details>
  );
}
