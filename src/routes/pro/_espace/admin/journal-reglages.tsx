import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { ImageField, JournalTabs } from "@/components/journal/journal-editor";
import {
  adminDeleteAuthorFn,
  adminDeleteCategoryFn,
  adminDeleteDossierFn,
  adminJournalSettingsFn,
  adminSaveAuthorFn,
  adminSaveCategoryFn,
  adminSaveDossierFn,
} from "@/lib/journal/journal-admin.functions";
import { slugify } from "@/lib/journal/types";

export const Route = createFileRoute("/pro/_espace/admin/journal-reglages")({
  loader: () => adminJournalSettingsFn(),
  head: () => ({ meta: [{ title: "Rubriques et auteurs · Journal | GLAM lighting" }] }),
  component: Settings,
});

type Cat = Awaited<ReturnType<typeof adminJournalSettingsFn>>["categories"][number];
type Dos = Awaited<ReturnType<typeof adminJournalSettingsFn>>["dossiers"][number];
type Aut = Awaited<ReturnType<typeof adminJournalSettingsFn>>["authors"][number];

function CategoryForm({ c, onDone }: { c?: Cat; onDone: () => void }) {
  const { act, busy, error } = useAction();
  const [v, setV] = useState({
    cover: c?.cover ?? "",
    description: c?.description ?? "",
    kicker: c?.kicker ?? "",
    name: c?.name ?? "",
    position: c?.position ?? 99,
    seo_description: c?.seo_description ?? "",
    seo_title: c?.seo_title ?? "",
    slug: c?.slug ?? "",
  });
  return (
    <form
      className="pro-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await act(() => adminSaveCategoryFn({ data: { ...v, isNew: !c, slug: c ? c.slug : slugify(v.slug || v.name) } }));
        if (r) onDone();
      }}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      <label className="pro-field">
        <span className="pro-label">Nom</span>
        <input onChange={(e) => setV({ ...v, name: e.target.value })} required value={v.name} />
      </label>
      <label className="pro-field">
        <span className="pro-label">Sur-titre</span>
        <input onChange={(e) => setV({ ...v, kicker: e.target.value })} placeholder="Ex. Lumière" value={v.kicker} />
      </label>
      {!c ? (
        <label className="pro-field">
          <span className="pro-label">Adresse</span>
          <input onChange={(e) => setV({ ...v, slug: e.target.value })} placeholder={slugify(v.name)} value={v.slug} />
        </label>
      ) : null}
      <label className="pro-field">
        <span className="pro-label">Ordre</span>
        <input min={0} onChange={(e) => setV({ ...v, position: Number(e.target.value) })} type="number" value={v.position} />
      </label>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Présentation</span>
        <textarea onChange={(e) => setV({ ...v, description: e.target.value })} rows={2} value={v.description} />
      </label>
      <div className="pro-field pro-field-wide">
        <ImageField label="Image de la rubrique" onChange={(im) => setV({ ...v, cover: im.src })} value={{ src: v.cover }} withText={false} />
      </div>
      <label className="pro-field">
        <span className="pro-label">Titre pour Google</span>
        <input onChange={(e) => setV({ ...v, seo_title: e.target.value })} value={v.seo_title} />
      </label>
      <label className="pro-field">
        <span className="pro-label">Description pour Google</span>
        <input onChange={(e) => setV({ ...v, seo_description: e.target.value })} value={v.seo_description} />
      </label>
      <div className="pro-form-actions">
        <button className="pro-btn" disabled={busy} type="submit">
          Enregistrer
        </button>
        <button className="pro-btn-ghost" onClick={onDone} type="button">
          Annuler
        </button>
      </div>
    </form>
  );
}

function DossierForm({ d, onDone }: { d?: Dos; onDone: () => void }) {
  const { act, busy, error } = useAction();
  const [v, setV] = useState({
    cover: d?.cover ?? "",
    description: d?.description ?? "",
    kicker: d?.kicker ?? "Dossier",
    position: d?.position ?? 99,
    published: d ? !!d.published : true,
    slug: d?.slug ?? "",
    title: d?.title ?? "",
  });
  return (
    <form
      className="pro-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await act(() => adminSaveDossierFn({ data: { ...v, id: d?.id, slug: slugify(v.slug || v.title) } }));
        if (r) onDone();
      }}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      <label className="pro-field">
        <span className="pro-label">Titre</span>
        <input onChange={(e) => setV({ ...v, title: e.target.value })} required value={v.title} />
      </label>
      <label className="pro-field">
        <span className="pro-label">Adresse</span>
        <input onChange={(e) => setV({ ...v, slug: e.target.value })} placeholder={slugify(v.title)} value={v.slug} />
      </label>
      <label className="pro-field">
        <span className="pro-label">Sur-titre</span>
        <input onChange={(e) => setV({ ...v, kicker: e.target.value })} value={v.kicker} />
      </label>
      <label className="pro-field">
        <span className="pro-label">Ordre</span>
        <input min={0} onChange={(e) => setV({ ...v, position: Number(e.target.value) })} type="number" value={v.position} />
      </label>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Présentation</span>
        <textarea onChange={(e) => setV({ ...v, description: e.target.value })} rows={3} value={v.description} />
      </label>
      <div className="pro-field pro-field-wide">
        <ImageField label="Image du dossier" onChange={(im) => setV({ ...v, cover: im.src })} value={{ src: v.cover }} withText={false} />
      </div>
      <label className="pro-check pro-field-wide">
        <input checked={v.published} onChange={(e) => setV({ ...v, published: e.target.checked })} type="checkbox" />
        <span>Visible sur le magazine</span>
      </label>
      <div className="pro-form-actions">
        <button className="pro-btn" disabled={busy} type="submit">
          Enregistrer
        </button>
        <button className="pro-btn-ghost" onClick={onDone} type="button">
          Annuler
        </button>
      </div>
    </form>
  );
}

function AuthorForm({ au, onDone }: { au?: Aut; onDone: () => void }) {
  const { act, busy, error } = useAction();
  const [v, setV] = useState({ bio: au?.bio ?? "", name: au?.name ?? "", role: au?.role ?? "" });
  return (
    <form
      className="pro-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await act(() => adminSaveAuthorFn({ data: { ...v, id: au?.id } }));
        if (r) onDone();
      }}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      <label className="pro-field">
        <span className="pro-label">Nom</span>
        <input onChange={(e) => setV({ ...v, name: e.target.value })} required value={v.name} />
      </label>
      <label className="pro-field">
        <span className="pro-label">Fonction</span>
        <input onChange={(e) => setV({ ...v, role: e.target.value })} placeholder="Ex. Conseillère lumière" value={v.role} />
      </label>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Présentation</span>
        <textarea onChange={(e) => setV({ ...v, bio: e.target.value })} rows={3} value={v.bio} />
      </label>
      <div className="pro-form-actions">
        <button className="pro-btn" disabled={busy} type="submit">
          Enregistrer
        </button>
        <button className="pro-btn-ghost" onClick={onDone} type="button">
          Annuler
        </button>
      </div>
    </form>
  );
}

function Settings() {
  const { authors, categories, dossiers } = Route.useLoaderData();
  const [edit, setEdit] = useState<string | null>(null);
  const { act, error } = useAction();
  const done = () => setEdit(null);
  return (
    <>
      <PageHead kicker="Journal" lead="Organisez le magazine : rubriques, dossiers thématiques et signatures." title="Rubriques, dossiers et auteurs" />
      <JournalTabs current="reglages" />
      {error ? <Notice tone="error">{error}</Notice> : null}

      <section className="pro-panel">
        <div className="pro-panel-head">
          <h2 className="pro-h2">Rubriques</h2>
          <button className="pro-btn-line" onClick={() => setEdit("cat:new")} type="button">
            Nouvelle rubrique
          </button>
        </div>
        {edit === "cat:new" ? <CategoryForm onDone={done} /> : null}
        <ul className="pro-list">
          {categories.map((c) => (
            <li key={c.slug}>
              {edit === `cat:${c.slug}` ? (
                <div style={{ width: "100%" }}>
                  <CategoryForm c={c} onDone={done} />
                </div>
              ) : (
                <>
                  <span className="pro-list-main">
                    <a href={`/journal/rubrique/${c.slug}`} rel="noreferrer" target="_blank">
                      {c.name}
                    </a>
                    <span className="pro-list-meta">
                      {c.n} article{c.n > 1 ? "s" : ""} · /journal/rubrique/{c.slug}
                    </span>
                  </span>
                  <span className="jx-row">
                    <button className="pro-link" onClick={() => setEdit(`cat:${c.slug}`)} type="button">
                      Modifier
                    </button>
                    {c.n === 0 ? (
                      <button className="pro-link pro-link-danger" onClick={() => window.confirm("Supprimer cette rubrique ?") && act(() => adminDeleteCategoryFn({ data: { slug: c.slug } }))} type="button">
                        Supprimer
                      </button>
                    ) : null}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="pro-panel">
        <div className="pro-panel-head">
          <h2 className="pro-h2">Dossiers thématiques</h2>
          <button className="pro-btn-line" onClick={() => setEdit("dos:new")} type="button">
            Nouveau dossier
          </button>
        </div>
        {edit === "dos:new" ? <DossierForm onDone={done} /> : null}
        <ul className="pro-list">
          {dossiers.map((d) => (
            <li key={d.id}>
              {edit === `dos:${d.id}` ? (
                <div style={{ width: "100%" }}>
                  <DossierForm d={d} onDone={done} />
                </div>
              ) : (
                <>
                  <span className="pro-list-main">
                    <a href={`/journal/dossier/${d.slug}`} rel="noreferrer" target="_blank">
                      {d.title}
                    </a>
                    <span className="pro-list-meta">
                      {d.n} article{d.n > 1 ? "s" : ""} · {d.published ? "visible" : "masqué"}
                    </span>
                  </span>
                  <span className="jx-row">
                    <button className="pro-link" onClick={() => setEdit(`dos:${d.id}`)} type="button">
                      Modifier
                    </button>
                    <button className="pro-link pro-link-danger" onClick={() => window.confirm("Supprimer ce dossier ? Les articles sont conservés.") && act(() => adminDeleteDossierFn({ data: { id: d.id } }))} type="button">
                      Supprimer
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="pro-panel">
        <div className="pro-panel-head">
          <h2 className="pro-h2">Auteurs</h2>
          <button className="pro-btn-line" onClick={() => setEdit("aut:new")} type="button">
            Nouvel auteur
          </button>
        </div>
        {edit === "aut:new" ? <AuthorForm onDone={done} /> : null}
        <ul className="pro-list">
          {authors.map((au) => (
            <li key={au.id}>
              {edit === `aut:${au.id}` ? (
                <div style={{ width: "100%" }}>
                  <AuthorForm au={au} onDone={done} />
                </div>
              ) : (
                <>
                  <span className="pro-list-main">
                    {au.name}
                    <span className="pro-list-meta">
                      {au.role ?? ""} · {au.n} article{au.n > 1 ? "s" : ""}
                    </span>
                  </span>
                  <span className="jx-row">
                    <button className="pro-link" onClick={() => setEdit(`aut:${au.id}`)} type="button">
                      Modifier
                    </button>
                    <button className="pro-link pro-link-danger" onClick={() => window.confirm("Supprimer cet auteur ? Ses articles sont conservés sans signature.") && act(() => adminDeleteAuthorFn({ data: { id: au.id } }))} type="button">
                      Supprimer
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
