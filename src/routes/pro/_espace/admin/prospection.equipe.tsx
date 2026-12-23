import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Kpi, mad } from "@/components/glam/admin-ui";
import { fmtDate, Notice, PageHead, Pager, useAction } from "@/components/glam/pro-ui";
import { kindLabel, outcomeLabel, prospectName, stageLabel } from "@/components/glam/prospection-ui";
import { CONTACT_KINDS } from "@/lib/admin/options";
import { assignProspectsFn, distributeProspectsFn, importProspectsFn, prospectListFn, prospectsFromCrmFn } from "@/lib/admin/prospection.functions";
import { PROSPECT_STAGES } from "@/lib/admin/prospection-options";

const search = z.object({
  kind: z.string().max(20).optional().catch(undefined),
  owner: z.string().max(10).optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().catch(undefined),
  q: z.string().max(80).optional().catch(undefined),
  stage: z.string().max(20).optional().catch(undefined),
});

export const Route = createFileRoute("/pro/_espace/admin/prospection/equipe")({
  validateSearch: search,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) =>
    prospectListFn({ data: { kind: deps.kind || undefined, owner: deps.owner || undefined, page: deps.page, q: deps.q || undefined, stage: deps.stage || undefined } }),
  head: () => ({ meta: [{ title: "Équipe · Prospection | GLAM lighting" }] }),
  component: Team,
});

const PRO_KINDS = (Object.keys(CONTACT_KINDS) as (keyof typeof CONTACT_KINDS)[]).filter((k) => k !== "particulier");

function Team() {
  const d = Route.useLoaderData();
  const sp = Route.useSearch();
  const { act, busy, error } = useAction();
  const [picked, setPicked] = useState<number[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const href = (page: number) => {
    const u = new URLSearchParams(Object.entries({ ...sp, page: String(page) }).filter(([, v]) => v) as [string, string][]);
    return `?${u}`;
  };
  const open = (d.stages.a_appeler ?? 0) + (d.stages.a_rappeler ?? 0) + (d.stages.interesse ?? 0);
  return (
    <>
      <PageHead kicker="Prospection" lead="L'activité de chaque commercial, la liste complète des prospects, leur répartition et l'ajout de nouvelles listes." title="Suivi de l'équipe">
        <Link className="pro-btn-line" to="/pro/admin/prospection">
          Mes appels du jour
        </Link>
        <Link className="pro-btn" to="/pro/admin/prospection/recovery">
          Anciens clients à relancer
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
        <Kpi label="Prospects en cours" value={open} />
        <Kpi label="Rendez-vous pris" tone={d.stages.rdv ? "ok" : undefined} value={d.stages.rdv ?? 0} />
        <Kpi label="Devenus clients" value={d.stages.gagne ?? 0} />
        <Kpi label="Ne plus appeler" value={d.stages.stop ?? 0} />
      </div>

      <section className="pro-panel">
        <h2 className="pro-h2">Activité par commercial</h2>
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Commercial</th>
                <th className="num">Appels aujourd'hui</th>
                <th className="num">Appels 7 jours</th>
                <th className="num">Intéressés 7 j.</th>
                <th className="num">RDV 7 j.</th>
                <th className="num">Prospects en cours</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {d.perRep.map((r) => (
                <tr key={r.user_id}>
                  <td>{r.name}</td>
                  <td className="num">{r.today}</td>
                  <td className="num">{r.week}</td>
                  <td className="num">{r.ok_week}</td>
                  <td className="num">{r.rdv_week}</td>
                  <td className="num">{r.queue}</td>
                  <td>
                    <Link search={{ pour: r.user_id }} to="/pro/admin/prospection">
                      Sa liste
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="pro-panel">
        <h2 className="pro-h2">Tous les prospects ({d.total})</h2>
        <form method="get" style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "end", marginBottom: "1rem" }}>
          <label className="pro-field">
            <span className="pro-label">Recherche</span>
            <input defaultValue={sp.q ?? ""} name="q" placeholder="Nom, téléphone, ville…" />
          </label>
          <label className="pro-field">
            <span className="pro-label">Étape</span>
            <select defaultValue={sp.stage ?? ""} name="stage">
              <option value="">Toutes</option>
              {Object.entries(PROSPECT_STAGES).map(([k, l]) => (
                <option key={k} value={k}>
                  {l} ({d.stages[k] ?? 0})
                </option>
              ))}
            </select>
          </label>
          <label className="pro-field">
            <span className="pro-label">Cible</span>
            <select defaultValue={sp.kind ?? ""} name="kind">
              <option value="">Toutes</option>
              {PRO_KINDS.map((k) => (
                <option key={k} value={k}>
                  {CONTACT_KINDS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="pro-field">
            <span className="pro-label">Commercial</span>
            <select defaultValue={sp.owner ?? ""} name="owner">
              <option value="">Tous</option>
              <option value="aucun">Non attribués</option>
              {d.team.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <button className="pro-btn-line" type="submit">
            Filtrer
          </button>
        </form>

        {d.manager && picked.length ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center", marginBottom: "1rem" }}>
            <span>{picked.length} sélectionné(s) : attribuer à</span>
            {d.team.map((t) => (
              <button
                className="pro-btn-line"
                disabled={busy}
                key={t.id}
                onClick={() =>
                  void act(() => assignProspectsFn({ data: { ids: picked, ownerId: t.id } })).then((r) => {
                    if (r) {
                      setMsg(`${picked.length} prospect(s) attribué(s) à ${t.name}.`);
                      setPicked([]);
                    }
                  })
                }
                type="button"
              >
                {t.name}
              </button>
            ))}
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
                      onChange={(e) => setPicked(e.target.checked ? d.rows.map((r) => r.contact_id) : [])}
                      type="checkbox"
                    />
                  </th>
                ) : null}
                <th>Prospect</th>
                <th>Cible</th>
                <th>Ville</th>
                <th className="num">CA généré</th>
                <th>Dernier achat</th>
                <th>Étape</th>
                <th>Dernier appel</th>
                <th>Commercial</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((r) => (
                <tr key={r.contact_id}>
                  {d.manager ? (
                    <td>
                      <input
                        aria-label={`Sélectionner ${prospectName(r)}`}
                        checked={picked.includes(r.contact_id)}
                        onChange={(e) => setPicked((x) => (e.target.checked ? [...x, r.contact_id] : x.filter((i) => i !== r.contact_id)))}
                        type="checkbox"
                      />
                    </td>
                  ) : null}
                  <td>
                    <Link params={{ id: String(r.contact_id) }} to="/pro/admin/prospection/$id">
                      {prospectName(r)}
                    </Link>
                  </td>
                  <td>{kindLabel(r.kind)}</td>
                  <td>{r.city ?? ""}</td>
                  <td className="num">{r.ca ? mad(r.ca) : "—"}</td>
                  <td>{r.last_buy ? fmtDate(r.last_buy) : "—"}</td>
                  <td>{stageLabel(r.stage)}</td>
                  <td>{outcomeLabel(r.last_outcome)}</td>
                  <td>{r.owner ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={d.page} pages={d.pages} to={href} />
      </section>

      {d.manager ? <SharePanel team={d.team} /> : null}

      {d.manager ? (
        <div className="pro-grid-2" style={{ marginTop: "1.5rem" }}>
          <ImportPanel team={d.team} />
          <CrmPanel team={d.team} />
        </div>
      ) : null}
    </>
  );
}

function ImportPanel({ team }: { team: { id: number; name: string }[] }) {
  const { act, busy, error } = useAction();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <section className="pro-panel">
      <h2 className="pro-h2">Importer une liste</h2>
      <p className="pro-hint">
        Dans Excel, sélectionnez le tableau avec sa ligne d'en-têtes, copiez, puis collez ici. Colonnes reconnues : Société, Contact, Type, Téléphone, E-mail, Ville, Site,
        Adresse, Note, Priorité (1 haute, 2 normale, 3 basse). Les numéros ou e-mails déjà présents dans le CRM sont ignorés.
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {msg ? <Notice tone="ok">{msg}</Notice> : null}
      <form
        className="pro-form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const form = e.currentTarget;
          void act(() =>
            importProspectsFn({
              data: {
                defaultKind: (String(f.get("kind")) || undefined) as keyof typeof CONTACT_KINDS | undefined,
                ownerId: Number(f.get("owner")) || null,
                source: String(f.get("source") ?? ""),
                text: String(f.get("text") ?? ""),
              },
            }),
          ).then((r) => {
            if (r) {
              setMsg(`${r.added} prospect(s) ajouté(s), ${r.skipped} ligne(s) ignorée(s) (doublon ou sans téléphone ni e-mail).`);
              form.reset();
            }
          });
        }}
      >
        <label className="pro-field">
          <span className="pro-label">Attribuer à</span>
          <select name="owner">
            <option value="">Personne pour l'instant</option>
            {team.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="pro-field">
          <span className="pro-label">Cible si pas de colonne Type</span>
          <select name="kind">
            {PRO_KINDS.map((k) => (
              <option key={k} value={k}>
                {CONTACT_KINDS[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="pro-field pro-field-wide">
          <span className="pro-label">Origine de la liste</span>
          <input name="source" placeholder="Ex. Salon déco 2026, fichier de Yasmine…" />
        </label>
        <label className="pro-field pro-field-wide">
          <span className="pro-label">Tableau collé</span>
          <textarea name="text" placeholder={"Société\tContact\tType\tTéléphone\tE-mail\tVille"} required rows={8} />
        </label>
        <div className="pro-form-actions">
          <button className="pro-btn" disabled={busy} type="submit">
            {busy ? "Import…" : "Importer"}
          </button>
        </div>
      </form>
    </section>
  );
}

function CrmPanel({ team }: { team: { id: number; name: string }[] }) {
  const { act, busy, error } = useAction();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <section className="pro-panel">
      <h2 className="pro-h2">Relancer les pros du CRM</h2>
      <p className="pro-hint">Ajoute à la prospection les contacts professionnels du CRM qui n'ont rien acheté depuis la période choisie. Ceux marqués inactifs sont exclus.</p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {msg ? <Notice tone="ok">{msg}</Notice> : null}
      <form
        className="pro-form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const kinds = f.getAll("kinds").map(String) as (keyof typeof CONTACT_KINDS)[];
          void act(() => prospectsFromCrmFn({ data: { kinds, months: Number(f.get("months")) || 0, ownerId: Number(f.get("owner")) || null } })).then(
            (r) => r && setMsg(`${r.added} contact(s) ajouté(s) à la prospection.`),
          );
        }}
      >
        <fieldset className="pro-field pro-field-wide" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="pro-label">Cibles</legend>
          {PRO_KINDS.map((k) => (
            <label key={k} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <input defaultChecked={k !== "autre"} name="kinds" type="checkbox" value={k} /> {CONTACT_KINDS[k]}
            </label>
          ))}
        </fieldset>
        <label className="pro-field">
          <span className="pro-label">Sans achat depuis</span>
          <select defaultValue="12" name="months">
            <option value="0">Peu importe</option>
            <option value="6">6 mois</option>
            <option value="12">12 mois</option>
            <option value="24">24 mois</option>
          </select>
        </label>
        <label className="pro-field">
          <span className="pro-label">Attribuer à</span>
          <select name="owner">
            <option value="">Leur commercial actuel</option>
            {team.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <div className="pro-form-actions">
          <button className="pro-btn" disabled={busy} type="submit">
            Ajouter à la prospection
          </button>
        </div>
      </form>
    </section>
  );
}

function SharePanel({ team }: { team: { id: number; name: string }[] }) {
  const { act, busy, error } = useAction();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <section className="pro-panel" style={{ marginTop: "1.5rem" }}>
      <h2 className="pro-h2">Répartir les prospects non attribués</h2>
      <p className="pro-hint">Chaque commercial coché reçoit sa part, les prospects prioritaires d'abord, à tour de rôle. Ils apparaissent aussitôt dans « Mes appels du jour ».</p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {msg ? <Notice tone="ok">{msg}</Notice> : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const ids = new FormData(e.currentTarget).getAll("who").map(Number).filter(Boolean);
          void act(() => distributeProspectsFn({ data: { ownerIds: ids } })).then((r) => r && setMsg(`${r.shared} prospect(s) réparti(s).`));
        }}
        style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem 1.5rem", alignItems: "center" }}
      >
        {team.map((t) => (
          <label key={t.id} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <input name="who" type="checkbox" value={t.id} /> {t.name}
          </label>
        ))}
        <button className="pro-btn" disabled={busy} type="submit">
          Répartir
        </button>
      </form>
    </section>
  );
}
