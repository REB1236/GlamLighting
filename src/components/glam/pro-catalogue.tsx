import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { addItemFn, toggleFavoriteFn } from "@/lib/pro/pro.functions";

import { Dialog, formValues, Notice, opt, PriceBlock, useAction, type PriceInfo } from "./pro-ui";

export interface ProjectChoice {
  id: number;
  name: string;
  spaces: { id: number; name: string }[];
}

export interface CatalogueCard {
  id: number;
  slug: string;
  name: string;
  brand: string;
  detail: string;
  ref: string;
  img: { src: string; s: string; bg: string };
  pro: PriceInfo;
  favorite?: boolean;
}

const KEY = "glam-compare";

export function readCompare(): number[] {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is number => typeof x === "number").slice(0, 4) : [];
  } catch {
    return [];
  }
}

export function useCompare() {
  const [ids, setIds] = useState<number[]>([]);
  useEffect(() => setIds(readCompare()), []);
  function toggle(id: number) {
    setIds((cur) => {
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-4);
      try {
        window.sessionStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }
  function clear() {
    setIds([]);
    try {
      window.sessionStorage.removeItem(KEY);
    } catch {
      /* storage unavailable */
    }
  }
  return { clear, ids, toggle };
}

export function AddToProject({ productId, productName, projects, variants, preset, onDone }: {
  productId: number;
  productName: string;
  projects: ProjectChoice[];
  variants?: string[];
  preset?: { projet?: number; espace?: number };
  onDone: (projectId: number) => void;
}) {
  const { act, busy, error } = useAction();
  const [projectId, setProjectId] = useState<string>(preset?.projet ? String(preset.projet) : projects[0] ? String(projects[0].id) : "new");
  const project = projects.find((p) => String(p.id) === projectId);
  return (
    <form
      className="pro-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        const space = v.space ?? "";
        const r = await act(() =>
          addItemFn({
            data: {
              comment: opt(v.comment),
              newProject: projectId === "new" ? opt(v.newProject) : undefined,
              newSpace: space === "new" || projectId === "new" ? opt(v.newSpace) : undefined,
              productId,
              projectId: projectId === "new" ? undefined : Number(projectId),
              qty: Math.max(1, Number(v.qty) || 1),
              spaceId: space && space !== "new" ? Number(space) : undefined,
              variant: opt(v.variant),
            },
          }),
        );
        if (r) onDone(r.projectId);
      }}
    >
      {error ? <div className="pro-field-wide"><Notice tone="error">{error}</Notice></div> : null}
      <p className="pro-field-wide" style={{ margin: 0, fontFamily: "var(--g-serif)", fontSize: "1.3rem" }}>{productName}</p>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Projet</span>
        <select name="project" onChange={(e) => setProjectId(e.target.value)} value={projectId}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value="new">Nouveau projet…</option>
        </select>
      </label>
      {projectId === "new" ? (
        <label className="pro-field pro-field-wide">
          <span className="pro-label">Nom du nouveau projet</span>
          <input name="newProject" required />
        </label>
      ) : null}
      {project ? (
        <label className="pro-field">
          <span className="pro-label">Espace</span>
          <select defaultValue={preset?.espace && project.spaces.some((s) => s.id === preset.espace) ? String(preset.espace) : project.spaces[0] ? String(project.spaces[0].id) : "new"} key={project.id} name="space">
            {project.spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value="new">Autre espace…</option>
          </select>
        </label>
      ) : null}
      <label className="pro-field">
        <span className="pro-label">{project ? "Nom de l'espace, si autre" : "Espace"}</span>
        <input name="newSpace" placeholder="Salon, hall, terrasse…" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Quantité</span>
        <input defaultValue={1} inputMode="numeric" min={1} name="qty" type="number" />
      </label>
      {variants?.length ? (
        <label className="pro-field">
          <span className="pro-label">Finition ou taille</span>
          <select name="variant">
            {variants.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Commentaire</span>
        <input name="comment" placeholder="Hauteur de pose, finition souhaitée…" />
      </label>
      <div className="pro-form-actions">
        <button className="pro-btn" disabled={busy} type="submit">
          Ajouter au projet
        </button>
      </div>
    </form>
  );
}

export function ProCard({ c, projects, compare, preset }: {
  c: CatalogueCard;
  projects: ProjectChoice[];
  compare?: { ids: number[]; toggle: (id: number) => void };
  preset?: { projet?: number; espace?: number };
}) {
  const [fav, setFav] = useState(Boolean(c.favorite));
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<number | null>(null);
  const { act } = useAction();
  const inCompare = compare?.ids.includes(c.id) ?? false;
  return (
    <article className="pro-card">
      <Link className={`pro-card-media glam-bg-${c.img.bg}`} params={{ slug: c.slug }} to="/pro/catalogue/$slug">
        <img alt={`${c.name}, ${c.brand}`} height={600} loading="lazy" src={c.img.s} width={480} />
      </Link>
      <div className="pro-card-tools">
        <button
          aria-label={fav ? "Retirer des favoris" : "Ajouter aux favoris"}
          aria-pressed={fav}
          onClick={async () => {
            setFav((v) => !v);
            const r = await act(() => toggleFavoriteFn({ data: { productId: c.id } }), { refresh: false });
            if (r) setFav(r.favorite);
          }}
          type="button"
        >
          ♥
        </button>
        {compare ? (
          <button aria-label={inCompare ? "Retirer de la comparaison" : "Comparer"} aria-pressed={inCompare} onClick={() => compare.toggle(c.id)} type="button">
            ⇄
          </button>
        ) : null}
      </div>
      <span className="pro-card-brand">{c.brand}</span>
      <Link className="pro-card-name" params={{ slug: c.slug }} to="/pro/catalogue/$slug">
        {c.name}
      </Link>
      <span className="pro-card-meta">
        {c.detail}
        {c.ref ? ` · ${c.ref}` : ""}
      </span>
      <PriceBlock compact pro={c.pro} />
      <span className="pro-card-avail">
        {c.pro.availability}
        {c.pro.leadTime ? ` · ${c.pro.leadTime}` : ""}
      </span>
      {added ? (
        <Link className="pro-link" params={{ id: String(added) }} to="/pro/projets/$id">
          Ajouté · voir le projet
        </Link>
      ) : (
        <button className="pro-btn-line" onClick={() => setOpen(true)} style={{ marginTop: "0.4rem" }} type="button">
          Ajouter au projet
        </button>
      )}
      <Dialog onClose={() => setOpen(false)} open={open} title="Ajouter au projet">
        <AddToProject
          onDone={(id) => {
            setAdded(id);
            setOpen(false);
          }}
          preset={preset}
          productId={c.id}
          productName={`${c.brand} ${c.name}`}
          projects={projects}
        />
      </Dialog>
    </article>
  );
}
