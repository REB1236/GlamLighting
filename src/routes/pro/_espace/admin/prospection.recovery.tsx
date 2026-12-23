import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Kpi, mad } from "@/components/glam/admin-ui";
import { fmtDate, Notice, PageHead, Pager, useAction } from "@/components/glam/pro-ui";
import { kindLabel, prospectName, stageLabel } from "@/components/glam/prospection-ui";
import { CONTACT_KINDS } from "@/lib/admin/options";
import { setDirectionFn } from "@/lib/admin/direction.functions";
import { recoveryAddFn, recoveryListFn } from "@/lib/admin/prospection.functions";

const search = z.object({
  kind: z.string().max(20).optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().catch(undefined),
  q: z.string().max(80).optional().catch(undefined),
  state: z.enum(["tous", "libres", "file"]).optional().catch(undefined),
});

export const Route = createFileRoute("/pro/_espace/admin/prospection/recovery")({
  validateSearch: search,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) =>
    recoveryListFn({ data: { kind: deps.kind || undefined, page: deps.page, q: deps.q || undefined, state: deps.state } }),
  head: () => ({ meta: [{ title: "Anciens clients à relancer · Prospection | GLAM lighting" }] }),
  component: Recovery,
});

const PRO_KINDS = (Object.keys(CONTACT_KINDS) as (keyof typeof CONTACT_KINDS)[]).filter((k) => k !== "particulier");

function Recovery() {
  const d = Route.useLoaderData();
  const sp = Route.useSearch();
  const { act, busy, error } = useAction();
  const [picked, setPicked] = useState<number[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const vendeurs = d.team.filter((t) => t.role === "vendeur");
  const href = (page: number) => {
    const u = new URLSearchParams(Object.entries({ ...sp, page: String(page) }).filter(([, v]) => v) as [string, string][]);
    return `?${u}`;
  };
  const free = d.rows.filter((r) => !r.stage).map((r) => r.id);

  function add(ownerIds: number[], label: string) {
    void act(() => recoveryAddFn({ data: { ids: picked, ownerIds } })).then((r) => {
      if (r) {
        setMsg(`${r.added} client(s) ajouté(s) à la liste d'appels de ${label}.`);
        setPicked([]);
      }
    });
  }

  return (
    <>
      <PageHead
        kicker="Prospection · Revenue Recovery"
        lead="Les clients professionnels, et les gros clients de tout type (20 000 MAD et plus), qui n'ont rien acheté depuis 12 mois, du plus gros acheteur au plus petit. Ils connaissent déjà GLAM : c'est le chiffre d'affaires le plus rapide à récupérer."
        title="Anciens clients à relancer"
      >
        <Link className="pro-btn-line" to="/pro/admin/prospection">
          Mes appels du jour
        </Link>
        {d.manager ? (
          <Link className="pro-btn-line" to="/pro/admin/prospection/strategiques">
            Clients stratégiques
          </Link>
        ) : null}
      </PageHead>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {msg ? <Notice tone="ok">{msg}</Notice> : null}

      <div className="ax-kpis">
        <Kpi label="Clients dormants" value={d.kpi.n} />
        <Kpi label="Ce qu'ils ont acheté (TTC, depuis 2020)" value={mad(d.kpi.value)} />
        <Kpi label="Mis dans une liste d'appels" value={d.kpi.queued} />
        <Kpi label="Déjà appelés" value={d.kpi.called} />
        <Kpi label="Rendez-vous pris" tone={d.kpi.rdv ? "ok" : undefined} value={d.kpi.rdv} />
        <Kpi label={`CA récupéré (${d.kpi.back.n} vente${d.kpi.back.n > 1 ? "s" : ""})`} tone={d.kpi.back.value ? "ok" : undefined} value={mad(d.kpi.back.value)} />
      </div>
      <p className="pro-hint">
        {d.kpi.withHistory} de ces clients ont des achats rattachés à leur fiche.
        {d.kpi.n > d.kpi.withHistory
          ? ` ${d.kpi.n - d.kpi.withHistory} autre(s) sont marqués « client » dans l'ERP sans achat rattaché : ils sont en bas de la liste.`
          : ""}{" "}
        Le CA récupéré compte les ventes faites par ces clients après leur mise en relance.
      </p>

      <section className="pro-panel">
        <form method="get" style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "end", marginBottom: "1rem" }}>
          <label className="pro-field">
            <span className="pro-label">Recherche</span>
            <input defaultValue={sp.q ?? ""} name="q" placeholder="Nom, société, téléphone…" />
          </label>
          <label className="pro-field">
            <span className="pro-label">Cible</span>
            <select defaultValue={sp.kind ?? ""} name="kind">
              <option value="">Toutes</option>
              {(["particulier", ...PRO_KINDS] as (keyof typeof CONTACT_KINDS)[]).map((k) => (
                <option key={k} value={k}>
                  {CONTACT_KINDS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="pro-field">
            <span className="pro-label">Afficher</span>
            <select defaultValue={sp.state ?? "tous"} name="state">
              <option value="tous">Tous</option>
              <option value="libres">Pas encore dans une liste</option>
              <option value="file">Déjà dans une liste</option>
            </select>
          </label>
          <button className="pro-btn-line" type="submit">
            Filtrer
          </button>
        </form>

        {d.manager ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center", marginBottom: "1rem" }}>
            {picked.length ? (
              <>
                <span>{picked.length} sélectionné(s) : mettre dans la liste de</span>
                {d.team.map((t) => (
                  <button className="pro-btn-line" disabled={busy} key={t.id} onClick={() => add([t.id], t.name)} type="button">
                    {t.name}
                  </button>
                ))}
                {vendeurs.length > 1 ? (
                  <button className="pro-btn" disabled={busy} onClick={() => add(vendeurs.map((v) => v.id), vendeurs.map((v) => v.name).join(" et "))} type="button">
                    Répartir entre {vendeurs.map((v) => v.name.split(" ")[0]).join(" et ")}
                  </button>
                ) : null}
                <button
                  className="pro-btn-line"
                  disabled={busy}
                  onClick={() =>
                    void act(() => setDirectionFn({ data: { ids: picked, on: true } })).then((r) => {
                      if (r) {
                        setMsg(`${picked.length} client(s) mis de côté dans les clients stratégiques.`);
                        setPicked([]);
                      }
                    })
                  }
                  type="button"
                >
                  Mettre de côté (stratégique)
                </button>
              </>
            ) : free.length ? (
              <button className="pro-btn-line" onClick={() => setPicked(free)} type="button">
                Sélectionner les {free.length} de cette page pas encore dans une liste
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                {d.manager ? (
                  <th>
                    <input
                      aria-label="Tout sélectionner"
                      checked={picked.length > 0 && picked.length === d.rows.length}
                      onChange={(e) => setPicked(e.target.checked ? d.rows.map((r) => r.id) : [])}
                      type="checkbox"
                    />
                  </th>
                ) : null}
                <th>Client</th>
                <th>Cible</th>
                <th className="num">Achats</th>
                <th className="num">Total TTC</th>
                <th>Dernier achat</th>
                <th>Marques</th>
                <th>Suivi</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((r) => (
                <tr key={r.id}>
                  {d.manager ? (
                    <td>
                      <input
                        aria-label={`Sélectionner ${prospectName(r)}`}
                        checked={picked.includes(r.id)}
                        onChange={(e) => setPicked((x) => (e.target.checked ? [...x, r.id] : x.filter((i) => i !== r.id)))}
                        type="checkbox"
                      />
                    </td>
                  ) : null}
                  <td>
                    {r.stage ? (
                      <Link params={{ id: String(r.id) }} to="/pro/admin/prospection/$id">
                        {prospectName(r)}
                      </Link>
                    ) : (
                      <Link params={{ id: String(r.id) }} to="/pro/admin/crm/$id">
                        {prospectName(r)}
                      </Link>
                    )}
                    {r.company && (r.first_name || r.last_name) ? (
                      <span className="pro-list-meta" style={{ display: "block" }}>
                        {r.company_contact_id ? `Société : ${r.company}` : [r.first_name, r.last_name].filter(Boolean).join(" ")}
                      </span>
                    ) : null}
                  </td>
                  <td>{kindLabel(r.kind)}</td>
                  <td className="num">{r.n || "—"}</td>
                  <td className="num">{r.n ? mad(r.total) : "—"}</td>
                  <td>{r.last_at ? fmtDate(r.last_at) : "—"}</td>
                  <td>{r.brands ?? ""}</td>
                  <td>
                    {r.do_not_contact ? "Ne plus appeler" : r.stage ? `${stageLabel(r.stage)}${r.owner ? ` · ${r.owner}` : ""}` : <span className="pro-muted">Pas encore</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={d.page} pages={d.pages} to={href} />
      </section>
    </>
  );
}
