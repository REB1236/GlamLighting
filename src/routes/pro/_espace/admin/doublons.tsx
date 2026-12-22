import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Kpi, mad } from "@/components/glam/admin-ui";
import { fmtDate, Notice, PageHead, Pager, useAction } from "@/components/glam/pro-ui";
import { kindLabel } from "@/components/glam/prospection-ui";
import { linkGroupFn } from "@/lib/admin/company-link.functions";
import { dismissGroupFn, duplicatesFn, mergeGroupFn, mergeSureFn, undoMergeFn } from "@/lib/admin/merge.functions";

export const Route = createFileRoute("/pro/_espace/admin/doublons")({
  validateSearch: z.object({ page: z.coerce.number().int().min(1).optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => duplicatesFn({ data: { page: deps.page } }),
  head: () => ({ meta: [{ title: "Doublons · CRM | GLAM lighting" }] }),
  component: Duplicates,
});

type Data = Awaited<ReturnType<typeof duplicatesFn>>;
type Group = Data["possible"][number];
type Person = Group["contacts"][number];

function who(c: Person) {
  return [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company || `Contact #${c.id}`;
}

function PersonLine({ c }: { c: Person }) {
  return (
    <span className="pro-list-main">
      <Link params={{ id: String(c.id) }} to="/pro/admin/crm/$id">
        {who(c)}
      </Link>
      <span className="pro-list-meta">
        {kindLabel(c.kind)}
        {c.company && (c.first_name || c.last_name) ? ` · ${c.company}` : ""}
        {c.phone ? ` · ${c.phone}` : ""}
        {c.mobile && c.mobile !== c.phone ? ` · ${c.mobile}` : ""}
        {c.email ? ` · ${c.email}` : ""}
        {c.city ? ` · ${c.city}` : ""}
      </span>
      <span className="pro-list-meta">
        {c.sales_n ? `${c.sales_n} achat(s), ${mad(c.sales_total)}, dernier le ${fmtDate(c.last_sale)}` : "Aucun achat"}
        {` · fiche créée le ${fmtDate(c.created_at)}`}
        {c.ext_id ? ` · n° ERP ${c.ext_id}` : ""}
      </span>
    </span>
  );
}

function Duplicates() {
  const d = Route.useLoaderData();
  const sp = Route.useSearch();
  const router = useRouter();
  const { act, busy, error } = useAction();
  const [msg, setMsg] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  async function mergeAllSure() {
    let groups = 0;
    let extra = 0;
    for (;;) {
      setProgress(`Fusion en cours : ${groups} groupe(s) traité(s)…`);
      const r = await act(() => mergeSureFn({ data: { limit: 50 } }), { refresh: false });
      if (!r) break;
      groups += r.groups;
      extra += r.extra;
      if (!r.groups || !r.left) break;
    }
    setProgress(null);
    setMsg(`${groups} groupe(s) fusionné(s) : ${extra} fiche(s) en double rattachée(s) à leur fiche principale.`);
    await router.invalidate();
  }

  return (
    <>
      <PageHead
        kicker="CRM"
        lead="Un même client enregistré plusieurs fois. Une fusion ne supprime rien : les achats, notes et demandes passent sur la fiche principale, les doublons sont cachés, et chaque fusion peut être annulée."
        title="Doublons"
      >
        <Link className="pro-btn-line" to="/pro/admin/crm">
          Contacts
        </Link>
      </PageHead>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {msg ? <Notice tone="ok">{msg}</Notice> : null}
      {progress ? <Notice tone="ok">{progress}</Notice> : null}

      <div className="ax-kpis">
        <Kpi label="Fiches actives" value={d.contacts} />
        <Kpi label="Groupes de doublons sûrs" tone={d.sureCount ? "alert" : "ok"} value={d.sureCount} />
        <Kpi label="Fiches en trop (sûres)" value={d.sureExtra} />
        <Kpi label="Groupes à vérifier" value={d.possibleCount} />
        <Kpi label="Fiches déjà fusionnées" value={d.merged} />
      </div>

      <section className="pro-panel">
        <h2 className="pro-h2">Doublons sûrs ({d.sureCount})</h2>
        <p className="pro-hint">
          Même nom, avec le même téléphone ou le même e-mail. La fiche principale est celle qui a le plus d'achats, sinon la plus complète. Ses champs vides
          sont complétés, et les autres numéros vont dans ses notes. Les plus gros clients sont traités en premier.
        </p>
        {d.sureSample.length ? (
          <>
            <h3 className="px-step">Exemples</h3>
            {d.sureSample.map((g) => (
              <ul className="pro-list" key={g.key} style={{ marginBottom: "1rem" }}>
                {g.contacts.map((c) => (
                  <li key={c.id}>
                    <PersonLine c={c} />
                    <span className="pro-muted">{c.id === g.master ? "Fiche principale" : "Rattachée"}</span>
                  </li>
                ))}
              </ul>
            ))}
            {d.manager ? (
              <button className="pro-btn" disabled={busy || Boolean(progress)} onClick={() => void mergeAllSure()} type="button">
                Fusionner les {d.sureCount} groupes sûrs
              </button>
            ) : null}
          </>
        ) : (
          <p className="pro-muted">Aucun doublon sûr.</p>
        )}
      </section>

      <section className="pro-panel">
        <h2 className="pro-h2">À vérifier ({d.possibleCount})</h2>
        <p className="pro-hint">
          Même téléphone ou même e-mail, mais des noms différents : un couple, une société et son gérant, une faute de frappe… ou deux personnes sans rapport.
          Cochez les fiches qui sont la même personne, choisissez la principale, puis fusionnez. Sinon : « Ce ne sont pas les mêmes ».
        </p>
        {d.possible.map((g) => (
          <PossibleGroup g={g} key={g.key} manager={d.manager} />
        ))}
        <Pager page={d.page} pages={d.pages} to={(p) => `?page=${p}`} />
        {!d.possible.length ? <p className="pro-muted">Rien à vérifier{sp.page ? " sur cette page" : ""}.</p> : null}
      </section>

      <section className="pro-panel">
        <h2 className="pro-h2">Dernières fusions</h2>
        {d.log.length ? (
          <ul className="pro-list">
            {d.log.map((m) => (
              <li key={m.id}>
                <span className="pro-list-main">
                  <Link params={{ id: String(m.master_id) }} to="/pro/admin/crm/$id">
                    {m.name || `Contact #${m.master_id}`}
                  </Link>
                  <span className="pro-list-meta">
                    {(JSON.parse(m.dup_ids) as number[]).length} fiche(s) rattachée(s) · {m.rule} · {fmtDate(m.created_at, true)}
                    {m.author ? ` · ${m.author}` : ""}
                    {m.undone_at ? ` · annulée le ${fmtDate(m.undone_at, true)}` : ""}
                  </span>
                </span>
                {d.manager && !m.undone_at ? (
                  <button
                    className="pro-btn-line"
                    disabled={busy}
                    onClick={() => void act(() => undoMergeFn({ data: { id: m.id } })).then((r) => r && setMsg(`Fusion annulée : ${r.restored} fiche(s) rétablie(s).`))}
                    type="button"
                  >
                    Annuler
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="pro-muted">Aucune fusion pour l'instant.</p>
        )}
      </section>
    </>
  );
}

function PossibleGroup({ g, manager }: { g: Group; manager: boolean }) {
  const { act, busy, error } = useAction();
  const [master, setMaster] = useState(g.master);
  const [picked, setPicked] = useState<number[]>(g.contacts.map((c) => c.id));
  const dups = picked.filter((i) => i !== master);
  const companies = g.contacts.filter((c) => c.kind === "entreprise" || c.has_ice);
  const people = g.contacts.filter((c) => !(c.kind === "entreprise" || c.has_ice) && c.company_contact_id === null);
  const company = companies.length === 1 ? companies[0] : null;
  return (
    <div className="pro-panel" style={{ marginBottom: "1rem" }}>
      <p className="pro-label">
        {g.reason}
        {companies.length && people.length ? " · une société et une personne : rattachez la personne à sa société plutôt que de fusionner" : ""}
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <ul className="pro-list">
        {g.contacts.map((c) => (
          <li key={c.id}>
            {manager ? (
              <span style={{ display: "flex", flexDirection: "column", gap: "0.25rem", minWidth: "7rem" }}>
                <label>
                  <input
                    checked={picked.includes(c.id)}
                    onChange={(e) => setPicked((x) => (e.target.checked ? [...x, c.id] : x.filter((i) => i !== c.id)))}
                    type="checkbox"
                  />{" "}
                  Même personne
                </label>
                <label>
                  <input checked={master === c.id} name={`m-${g.key}`} onChange={() => setMaster(c.id)} type="radio" /> Principale
                </label>
              </span>
            ) : null}
            <PersonLine c={c} />
          </li>
        ))}
      </ul>
      {manager ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "0.75rem" }}>
          <button
            className="pro-btn"
            disabled={busy || !dups.length || !picked.includes(master)}
            onClick={() => void act(() => mergeGroupFn({ data: { dupIds: dups, masterId: master } }))}
            type="button"
          >
            Fusionner {dups.length + 1} fiches
          </button>
          {company && people.length ? (
            <button
              className="pro-btn-line"
              disabled={busy}
              onClick={() => void act(() => linkGroupFn({ data: { companyId: company.id, personIds: people.map((p) => p.id) } }))}
              type="button"
            >
              {people.length > 1 ? `Rattacher ces ${people.length} personnes` : `Rattacher ${who(people[0])}`} à la société {who(company)}
            </button>
          ) : null}
          <button
            className="pro-btn-line"
            disabled={busy}
            onClick={() => void act(() => dismissGroupFn({ data: { ids: g.contacts.map((c) => c.id), key: g.key } }))}
            type="button"
          >
            Ce ne sont pas les mêmes
          </button>
        </div>
      ) : null}
    </div>
  );
}
