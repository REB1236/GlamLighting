import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Kpi, mad } from "@/components/glam/admin-ui";
import { ObjectiveAlert } from "@/components/glam/objective-alert";
import { fmtDate, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { CONTACT_KINDS } from "@/lib/admin/options";
import { reportPageFn, saveReportFn } from "@/lib/admin/report.functions";

export const Route = createFileRoute("/pro/_espace/admin/rapport-du-soir")({
  validateSearch: z.object({ jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => reportPageFn({ data: { day: deps.jour } }),
  head: () => ({ meta: [{ title: "Rapport du soir | GLAM lighting" }] }),
  component: Page,
});

/** The form starts again from the stored report when another day is chosen. */
function Page() {
  const d = Route.useLoaderData();
  return <EveningReport key={d.day} />;
}

type Opp = { email: string; followUp: string; kind: keyof typeof CONTACT_KINDS; name: string; need: string; phone: string };

function inDays(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

const emptyOpp = (): Opp => ({ email: "", followUp: inDays(2), kind: "particulier", name: "", need: "", phone: "" });

function EveningReport() {
  const d = Route.useLoaderData();
  const navigate = useNavigate();
  const { act, busy, error } = useAction();
  const r = d.report;
  const [visitors, setVisitors] = useState(String(r?.visitors ?? ""));
  const [salesCount, setSalesCount] = useState(String(r?.sales_count ?? ""));
  const [salesTtc, setSalesTtc] = useState(r ? String(r.sales_ttc) : "");
  const [notes, setNotes] = useState(r?.notes ?? "");
  const [opps, setOpps] = useState<Opp[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const s = d.status;
  const set = (i: number, k: keyof Opp, v: string) => setOpps((x) => x.map((o, j) => (j === i ? ({ ...o, [k]: v } as Opp) : o)));

  async function save() {
    const res = await act(() =>
      saveReportFn({
        data: {
          day: d.day,
          notes,
          opps: opps.filter((o) => o.name.trim()).map((o) => ({ ...o, email: o.email || undefined, need: o.need || undefined, phone: o.phone || undefined })),
          salesCount: Number(salesCount) || 0,
          salesTtc: Number(String(salesTtc).replace(/\s/g, "").replace(",", ".")) || 0,
          visitors: Number(visitors) || 0,
        },
      }),
    );
    if (res) {
      setOpps([]);
      setDone(
        `Rapport ${res.updated ? "corrigé" : "enregistré"}${res.opps ? `, ${res.opps} opportunité(s) ajoutée(s) au CRM avec leur relance` : ""}.` +
          (res.mailed ? " Le récapitulatif a été envoyé par e-mail aux gérants." : " L'e-mail récapitulatif n'a pas pu partir : le rapport est bien enregistré dans le back-office."),
      );
    }
  }

  return (
    <>
      <PageHead
        kicker="Showroom"
        lead="À remplir chaque soir avant de partir. Les opportunités deviennent des fiches clients avec leur relance, et le cumul du mois se calcule tout seul."
        title="Rapport du soir"
      />
      {s.alert ? <ObjectiveAlert status={s} /> : null}

      <div className="ax-kpis">
        <Kpi label="CA commandé du mois (TTC)" tone={s.behind ? "alert" : "ok"} value={mad(s.cumul)} />
        <Kpi label={`Objectif (ambition ${mad(s.ambition)})`} value={mad(s.target)} />
        <Kpi label="Attendu à ce jour" value={mad(s.expected)} />
        <Kpi label="Fin de mois au rythme actuel" value={mad(s.forecast)} />
        <Kpi label={`Par jour d'ouverture restant (${s.openDaysLeft})`} value={mad(s.perDayNeeded)} />
      </div>

      <section className="pro-panel">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "end", marginBottom: "1rem" }}>
          <label className="pro-field">
            <span className="pro-label">Jour</span>
            <input
              max={d.today}
              onChange={(e) => void navigate({ search: { jour: e.target.value || undefined }, to: "/pro/admin/rapport-du-soir" })}
              type="date"
              value={d.day}
            />
          </label>
          {r ? (
            <span className="pro-muted">
              Déjà rempli{r.author ? ` par ${r.author}` : ""}
              {r.source !== "formulaire" ? " (repris de l'e-mail)" : ""}, modifié le {fmtDate(r.updated_at, true)}. Vous pouvez le corriger.
            </span>
          ) : null}
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {done ? <Notice tone="ok">{done}</Notice> : null}

        {d.canEdit ? (
          <div className="pro-form">
            <label className="pro-field">
              <span className="pro-label">Passages (personnes)</span>
              <input inputMode="numeric" min="0" onChange={(e) => setVisitors(e.target.value)} type="number" value={visitors} />
            </label>
            <label className="pro-field">
              <span className="pro-label">Ventes du jour</span>
              <input inputMode="numeric" min="0" onChange={(e) => setSalesCount(e.target.value)} type="number" value={salesCount} />
            </label>
            <label className="pro-field">
              <span className="pro-label">CA commandé du jour (MAD TTC)</span>
              <input inputMode="decimal" onChange={(e) => setSalesTtc(e.target.value)} value={salesTtc} />
            </label>
            <label className="pro-field pro-field-wide">
              <span className="pro-label">Remarques (facultatif)</span>
              <textarea onChange={(e) => setNotes(e.target.value)} rows={2} value={notes} />
            </label>

            <div className="pro-field-wide">
              <h2 className="pro-h2" style={{ fontSize: "1.2rem" }}>
                Nouvelles opportunités {d.opps.length ? `(${d.opps.length} déjà notée(s))` : ""}
              </h2>
              <p className="pro-hint">
                Une ligne par client qui a un projet ou un intérêt réel : nom, téléphone ou e-mail, et ce qu'il cherche. Il est ajouté au CRM avec une relance à la
                date choisie. Ne comptez pas les simples passages.
              </p>
              {d.opps.length ? (
                <ul className="pro-list">
                  {d.opps.map((o) => (
                    <li key={o.id}>
                      <span className="pro-list-main">
                        <Link params={{ id: String(o.contact_id) }} to="/pro/admin/crm/$id">
                          {o.name}
                        </Link>
                        <span className="pro-list-meta">
                          {o.phone ?? ""}
                          {o.need ? ` · ${o.need}` : ""}
                          {o.due_at ? ` · relance le ${fmtDate(o.due_at)}` : ""}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {opps.map((o, i) => (
                <div className="pro-panel" key={i} style={{ marginTop: "0.75rem" }}>
                  <div className="pro-form">
                    <label className="pro-field">
                      <span className="pro-label">Nom ou société</span>
                      <input onChange={(e) => set(i, "name", e.target.value)} value={o.name} />
                    </label>
                    <label className="pro-field">
                      <span className="pro-label">Type</span>
                      <select onChange={(e) => set(i, "kind", e.target.value)} value={o.kind}>
                        {Object.entries(CONTACT_KINDS).map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="pro-field">
                      <span className="pro-label">Téléphone</span>
                      <input inputMode="tel" onChange={(e) => set(i, "phone", e.target.value)} value={o.phone} />
                    </label>
                    <label className="pro-field">
                      <span className="pro-label">E-mail</span>
                      <input inputMode="email" onChange={(e) => set(i, "email", e.target.value)} type="email" value={o.email} />
                    </label>
                    <label className="pro-field pro-field-wide">
                      <span className="pro-label">Ce qu'il cherche</span>
                      <input onChange={(e) => set(i, "need", e.target.value)} placeholder="Ex. suspensions pour un salon double hauteur, villa à Souissi" value={o.need} />
                    </label>
                    <label className="pro-field">
                      <span className="pro-label">Relancer le</span>
                      <input onChange={(e) => set(i, "followUp", e.target.value)} type="date" value={o.followUp} />
                    </label>
                    <button className="pro-btn-line" onClick={() => setOpps((x) => x.filter((_, j) => j !== i))} type="button">
                      Retirer
                    </button>
                  </div>
                </div>
              ))}
              <button className="pro-btn-line" onClick={() => setOpps((x) => [...x, emptyOpp()])} style={{ marginTop: "0.75rem" }} type="button">
                + Ajouter une opportunité
              </button>
            </div>

            <div className="pro-form-actions">
              <button className="pro-btn" disabled={busy || visitors === "" || salesCount === "" || salesTtc === ""} onClick={() => void save()} type="button">
                {busy ? "Enregistrement…" : r ? "Corriger le rapport" : "Envoyer le rapport"}
              </button>
            </div>
          </div>
        ) : (
          <p className="pro-muted">Lecture seule.</p>
        )}
      </section>

      <section className="pro-panel">
        <h2 className="pro-h2">Le mois jour par jour</h2>
        <p className="pro-hint">
          CA déclaré : ce que l'équipe a noté le soir. CA ERP : les ventes importées de la caisse. Un écart signale une vente oubliée d'un côté ou de l'autre, ou un import
          pas encore fait.
        </p>
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Jour</th>
                <th>Rempli par</th>
                <th className="num">Passages</th>
                <th className="num">Ventes</th>
                <th className="num">CA déclaré</th>
                <th className="num">CA ERP</th>
                <th className="num">Opportunités</th>
              </tr>
            </thead>
            <tbody>
              {d.month.map((m) => {
                const erp = d.erpDays[m.day];
                const gap = erp ? Math.abs(erp.ttc - m.sales_ttc) > 1 : m.sales_ttc > 0;
                return (
                  <tr key={m.day}>
                    <td>
                      <Link search={{ jour: m.day }} to="/pro/admin/rapport-du-soir">
                        {fmtDate(m.day)}
                      </Link>
                    </td>
                    <td>
                      {m.author ?? "—"}
                      {m.source !== "formulaire" ? " (e-mail)" : ""}
                    </td>
                    <td className="num">{m.visitors}</td>
                    <td className="num">{m.sales_count}</td>
                    <td className="num">{mad(m.sales_ttc)}</td>
                    <td className={`num${gap ? " ax-red" : ""}`}>{erp ? mad(erp.ttc) : "—"}</td>
                    <td className="num">{m.opps}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="pro-hint">
          Total du mois : {s.reports} rapport(s), {s.visitors} passages, {s.sales} ventes, {mad(s.cumul)} TTC déclarés ; {mad(s.erp)} TTC dans l'ERP.
        </p>
      </section>
    </>
  );
}
