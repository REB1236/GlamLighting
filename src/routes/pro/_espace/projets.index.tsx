import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Badge, Dialog, Empty, fmtDate, formValues, Notice, opt, PageHead, useAction } from "@/components/glam/pro-ui";
import { createProjectFn, DEFAULT_SPACES, listProjectsFn, PROJECT_KINDS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/projets/")({
  validateSearch: z.object({ archives: z.boolean().optional().catch(undefined), nouveau: z.boolean().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ archived: Boolean(search.archives) }),
  loader: ({ deps }) => listProjectsFn({ data: deps }),
  head: () => ({ meta: [{ title: "Projets · Espace pro | GLAM lighting" }] }),
  component: Projects,
});

const STATUS: Record<string, string> = { archive: "Archivé", en_cours: "En cours", termine: "Terminé" };

export function ProjectForm({ initial, onSubmit, busy, submitLabel, showSpaces }: {
  initial?: Record<string, string | number | null>;
  onSubmit: (v: Record<string, string>, spaces: string[]) => void;
  busy: boolean;
  submitLabel: string;
  showSpaces?: boolean;
}) {
  const [spaces, setSpaces] = useState<string[]>(DEFAULT_SPACES.slice(0, 3));
  const val = (k: string) => (initial?.[k] == null ? undefined : String(initial[k]));
  return (
    <form
      className="pro-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(formValues(e.currentTarget), spaces);
      }}
    >
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Nom du projet</span>
        <input defaultValue={val("name")} name="name" placeholder="Villa Souissi, Hôtel Agdal…" required />
      </label>
      <label className="pro-field">
        <span className="pro-label">Client final</span>
        <input defaultValue={val("client")} name="client" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Localisation</span>
        <input defaultValue={val("location")} name="location" placeholder="Rabat, Casablanca…" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Type de projet</span>
        <select defaultValue={val("kind") ?? ""} name="kind">
          <option value="">Choisir</option>
          {PROJECT_KINDS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label className="pro-field">
        <span className="pro-label">Budget indicatif</span>
        <input defaultValue={val("budget")} name="budget" placeholder="Ex. 250 000 MAD" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Date prévisionnelle</span>
        <input defaultValue={val("target_date")} name="target_date" type="date" />
      </label>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Notes</span>
        <textarea defaultValue={val("notes")} name="notes" placeholder="Ambiance, contraintes techniques, planning…" />
      </label>
      {showSpaces ? (
        <fieldset className="pro-field pro-field-wide" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="pro-label" style={{ marginBottom: "0.5rem" }}>
            Espaces de départ
          </legend>
          <div className="pro-chips">
            {DEFAULT_SPACES.map((s) => (
              <button aria-pressed={spaces.includes(s)} key={s} onClick={() => setSpaces((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))} type="button">
                {s}
              </button>
            ))}
          </div>
          <span className="pro-hint">Vous pourrez en ajouter d'autres : chambres, hall, réception, salle de bain…</span>
        </fieldset>
      ) : null}
      <div className="pro-form-actions">
        <button className="pro-btn" disabled={busy} type="submit">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

function Projects() {
  const list = Route.useLoaderData();
  const search = Route.useSearch();
  const router = useRouter();
  const [open, setOpen] = useState(Boolean(search.nouveau));
  const { act, busy, error } = useAction();

  async function create(v: Record<string, string>, spaces: string[]) {
    const r = await act(() =>
      createProjectFn({
        data: { budget: opt(v.budget), client: opt(v.client), kind: opt(v.kind), location: opt(v.location), name: v.name ?? "", notes: opt(v.notes), spaces, target_date: opt(v.target_date) },
      }),
    );
    if (r) await router.navigate({ params: { id: String(r.id) }, to: "/pro/projets/$id" });
  }

  return (
    <>
      <PageHead kicker="Gestion de projets" lead="Organisez vos luminaires par espace, joignez plans et inspirations, puis demandez un devis global en un clic." title="Projets">
        <button className="pro-btn" onClick={() => setOpen(true)} type="button">
          Nouveau projet
        </button>
      </PageHead>
      <nav className="pro-tabs">
        <a aria-current={!search.archives ? "page" : undefined} href="/pro/projets">
          En cours
        </a>
        <a aria-current={search.archives ? "page" : undefined} href="/pro/projets?archives=true">
          Archivés
        </a>
      </nav>
      {list.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Projet</th>
                <th>Client</th>
                <th>Type</th>
                <th className="num">Espaces</th>
                <th className="num">Luminaires</th>
                <th>Échéance</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link params={{ id: String(p.id) }} to="/pro/projets/$id">
                      <strong style={{ fontWeight: 400 }}>{p.name}</strong>
                    </Link>
                    <div className="pro-list-meta">{p.location ?? ""}</div>
                  </td>
                  <td>{p.client ?? "—"}</td>
                  <td>{p.kind ?? "—"}</td>
                  <td className="num">{p.spaces}</td>
                  <td className="num">{p.items}</td>
                  <td>{p.target_date ? fmtDate(p.target_date) : "—"}</td>
                  <td>
                    <Badge label={STATUS[p.status] ?? p.status} status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          action={
            !search.archives ? (
              <button className="pro-btn" onClick={() => setOpen(true)} type="button">
                Créer mon premier projet
              </button>
            ) : undefined
          }
          title={search.archives ? "Aucun projet archivé" : "Aucun projet"}
        >
          {search.archives ? "" : "Un projet regroupe les luminaires d'un chantier, espace par espace."}
        </Empty>
      )}
      <Dialog onClose={() => setOpen(false)} open={open} title="Nouveau projet">
        {error ? <Notice tone="error">{error}</Notice> : null}
        <ProjectForm busy={busy} onSubmit={create} showSpaces submitLabel="Créer le projet" />
      </Dialog>
    </>
  );
}
