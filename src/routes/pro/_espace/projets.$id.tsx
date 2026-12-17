import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useRef, useState } from "react";

import { Badge, Dialog, Empty, fmtDate, fmtMoney, fmtSize, formValues, Notice, opt, PageHead, PriceBlock, useAction } from "@/components/glam/pro-ui";
import { getProjectFn, projectToQuoteFn, QUOTE_STATUS, spaceFn, updateItemFn, updateProjectFn, deleteFileFn } from "@/lib/pro/pro.functions";

import { ProjectForm } from "./projets.index";

export const Route = createFileRoute("/pro/_espace/projets/$id")({
  loader: ({ params }) => getProjectFn({ data: { id: Number(params.id) } }),
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.project.name ?? "Projet"} · Espace pro | GLAM lighting` }] }),
  component: Project,
});

type Data = Awaited<ReturnType<typeof getProjectFn>>;
type Line = Data["lines"][number];

function ItemRow({ line, projectId, spaces }: { line: Line; projectId: number; spaces: Data["spaces"] }) {
  const { act, busy, error } = useAction();
  const [editing, setEditing] = useState(false);
  const c = line.card;
  const update = (patch: { qty?: number; comment?: string; spaceId?: number; delete?: boolean }) =>
    act(() => updateItemFn({ data: { comment: patch.comment ?? line.comment ?? undefined, itemId: line.id, projectId, ...patch } }));
  return (
    <li className="pro-item">
      <span className="pro-thumb">{c ? <img alt="" loading="lazy" src={c.img.s} /> : null}</span>
      <div className="pro-item-body">
        <span className="pro-card-brand">{c?.brand}</span>
        {c ? (
          <Link params={{ slug: c.slug }} to="/pro/catalogue/$slug">
            {c.name}
          </Link>
        ) : (
          <span>Produit retiré du catalogue</span>
        )}
        <span className="pro-list-meta">
          {[c?.type, c?.ref ? `réf. ${c.ref}` : null, line.variant].filter(Boolean).join(" · ")}
        </span>
        {line.spec.map(([k, v]) => (
          <span className="pro-list-meta" key={k}>
            {k} : {v}
          </span>
        ))}
        {editing ? (
          <form
            className="pro-toolbar"
            onSubmit={async (e) => {
              e.preventDefault();
              const v = formValues(e.currentTarget);
              await update({ comment: v.comment ?? "", spaceId: Number(v.space) });
              setEditing(false);
            }}
            style={{ margin: "0.5rem 0 0" }}
          >
            <input defaultValue={line.comment ?? ""} name="comment" placeholder="Commentaire : hauteur de pose, finition, quantité à confirmer…" />
            <select defaultValue={line.space_id} name="space">
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button className="pro-btn-line" disabled={busy} type="submit">
              Enregistrer
            </button>
          </form>
        ) : line.comment ? (
          <span className="pro-small" style={{ fontStyle: "italic" }}>
            « {line.comment} »
          </span>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <span className="pro-head-actions" style={{ marginTop: "0.25rem" }}>
          <button className="pro-link" onClick={() => setEditing((v) => !v)} type="button">
            {editing ? "Annuler" : "Commentaire ou espace"}
          </button>
          <button className="pro-link pro-link-danger" disabled={busy} onClick={() => update({ delete: true })} type="button">
            Retirer
          </button>
        </span>
      </div>
      <div className="pro-item-side">
        <div aria-label="Quantité" className="pro-qty" role="group">
          <button aria-label="Diminuer" disabled={busy || line.qty <= 1} onClick={() => update({ qty: line.qty - 1 })} type="button">
            −
          </button>
          <span>{line.qty}</span>
          <button aria-label="Augmenter" disabled={busy} onClick={() => update({ qty: line.qty + 1 })} type="button">
            +
          </button>
        </div>
        {c ? <PriceBlock compact pro={c.pro} /> : null}
        {c?.pro.amount != null ? <span className="pro-list-meta">Total {fmtMoney(c.pro.amount * line.qty)}</span> : null}
        {c ? <span className="pro-card-avail">{c.pro.availability}</span> : null}
      </div>
    </li>
  );
}

function Uploader({ projectId, purpose, label, accept }: { projectId: number; purpose: "plan" | "inspiration"; label: string; accept: string }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.set("file", f);
      fd.set("purpose", purpose);
      fd.set("projectId", String(projectId));
      const r = await fetch("/pro/api/upload", { body: fd, method: "POST" });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        setError(`${f.name} : ${j.error ?? "envoi impossible"}`);
      }
    }
    if (ref.current) ref.current.value = "";
    setBusy(false);
    await router.invalidate();
  }
  return (
    <div className="pro-drop">
      <span>{label}</span>
      <label className="pro-file-btn">
        Choisir des fichiers
        <input accept={accept} multiple onChange={(e) => send(e.target.files)} ref={ref} type="file" />
      </label>
      {busy ? <span className="pro-muted">Envoi en cours…</span> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

function Project() {
  const d = Route.useLoaderData();
  const p = d.project;
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [quote, setQuote] = useState(false);
  const [space, setSpace] = useState(false);
  const { act, busy, error } = useAction();
  const total = d.lines.reduce((s, l) => s + (l.card?.pro.amount ?? 0) * l.qty, 0);
  const onRequest = d.lines.filter((l) => l.card?.pro.amount == null).length;
  const plans = d.files.filter((f) => f.kind === "plan");
  const photos = d.files.filter((f) => f.kind === "inspiration");

  return (
    <>
      <PageHead
        kicker={[p.kind, p.location].filter(Boolean).join(" · ") || "Projet"}
        lead={
          <>
            {p.client ? `Client : ${p.client}. ` : ""}
            {p.target_date ? `Échéance : ${fmtDate(String(p.target_date))}. ` : ""}
            {p.budget ? `Budget indicatif : ${p.budget}.` : ""}
          </>
        }
        title={p.name}
      >
        <button className="pro-btn-ghost" onClick={() => setEdit(true)} type="button">
          Modifier
        </button>
        <Link className="pro-btn-ghost" search={{ projet: p.id }} to="/pro/catalogue">
          Ajouter des luminaires
        </Link>
        <button className="pro-btn" disabled={!d.lines.length} onClick={() => setQuote(true)} type="button">
          Demander un devis
        </button>
      </PageHead>

      <div className="pro-stats">
        <div className="pro-stat">
          <span className="pro-stat-value">{d.lines.reduce((s, l) => s + l.qty, 0)}</span>
          <span className="pro-stat-label">Luminaires</span>
        </div>
        <div className="pro-stat">
          <span className="pro-stat-value">{d.spaces.length}</span>
          <span className="pro-stat-label">Espaces</span>
        </div>
        <div className="pro-stat">
          <span className="pro-stat-value" style={{ fontSize: "1.6rem" }}>{total ? fmtMoney(total) : "—"}</span>
          <span className="pro-stat-label">Estimation</span>
          {onRequest ? <span className="pro-stat-note">+ {onRequest} ligne(s) sur demande</span> : null}
        </div>
      </div>

      <div className="pro-grid-2">
        <section>
          <div className="pro-panel-head">
            <h2 className="pro-h2">Sélection par espace</h2>
            <button className="pro-btn-line" onClick={() => setSpace(true)} type="button">
              Ajouter un espace
            </button>
          </div>
          {d.spaces.length ? null : <Empty title="Aucun espace">Ajoutez un premier espace : salon, chambres, terrasse…</Empty>}
          {d.spaces.map((s) => {
            const lines = d.lines.filter((l) => l.space_id === s.id);
            return (
              <div className="pro-space" key={s.id}>
                <div className="pro-space-head">
                  <h3>{s.name}</h3>
                  <span className="pro-head-actions">
                    <span className="pro-list-meta">{lines.reduce((t, l) => t + l.qty, 0)} pièce(s)</span>
                    <button
                      className="pro-link"
                      onClick={async () => {
                        const name = window.prompt("Nouveau nom de l'espace", s.name);
                        if (name?.trim()) await act(() => spaceFn({ data: { action: "rename", name: name.trim(), projectId: p.id, spaceId: s.id } }));
                      }}
                      type="button"
                    >
                      Renommer
                    </button>
                    <button
                      className="pro-link pro-link-danger"
                      onClick={async () => {
                        if (window.confirm(`Supprimer l'espace « ${s.name} » et ses ${lines.length} ligne(s) ?`))
                          await act(() => spaceFn({ data: { action: "delete", projectId: p.id, spaceId: s.id } }));
                      }}
                      type="button"
                    >
                      Supprimer
                    </button>
                  </span>
                </div>
                {lines.length ? (
                  <ul className="pro-items">
                    {lines.map((l) => (
                      <ItemRow key={l.id} line={l} projectId={p.id} spaces={d.spaces} />
                    ))}
                  </ul>
                ) : (
                  <p className="pro-muted" style={{ margin: 0, padding: "1rem 1.25rem" }}>
                    Aucun luminaire.{" "}
                    <Link className="pro-link" search={{ espace: s.id, projet: p.id }} to="/pro/catalogue">
                      Parcourir le catalogue
                    </Link>
                  </p>
                )}
              </div>
            );
          })}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </section>

        <aside>
          <section className="pro-panel">
            <h2 className="pro-h2">Plans et fichiers</h2>
            {plans.length ? (
              <ul className="pro-list" style={{ marginBottom: "1rem" }}>
                {plans.map((f) => (
                  <li key={f.id}>
                    <span className="pro-list-main">
                      <a href={`/pro/api/fichier/${f.id}`} rel="noreferrer" target="_blank">
                        {f.filename}
                      </a>
                      <span className="pro-list-meta">
                        {fmtSize(f.size)} · {fmtDate(f.created_at)}
                      </span>
                    </span>
                    <button className="pro-link pro-link-danger" onClick={() => act(() => deleteFileFn({ data: { fileId: f.id } }))} type="button">
                      Supprimer
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <Uploader accept=".pdf,.dwg,.dxf,.rvt,.ifc,.zip,.jpg,.jpeg,.png,.docx,.xlsx,.skp" label="PDF, DWG, DXF, Revit, IFC, ZIP… 25 Mo maximum par fichier." projectId={p.id} purpose="plan" />
          </section>

          <section className="pro-panel">
            <h2 className="pro-h2">Inspirations</h2>
            {photos.length ? (
              <div className="pro-files" style={{ marginBottom: "1rem" }}>
                {photos.map((f) => (
                  <div className="pro-file" key={f.id}>
                    <a href={`/pro/api/fichier/${f.id}`} rel="noreferrer" target="_blank">
                      <img alt={f.filename} loading="lazy" src={`/pro/api/fichier/${f.id}`} />
                    </a>
                    <button className="pro-link pro-link-danger" onClick={() => act(() => deleteFileFn({ data: { fileId: f.id } }))} type="button">
                      Supprimer
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
            <Uploader accept="image/*" label="Photos d'ambiance, références, moodboard." projectId={p.id} purpose="inspiration" />
          </section>

          {p.notes ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Notes</h2>
              <p style={{ margin: 0, whiteSpace: "pre-line", lineHeight: 1.6 }}>{String(p.notes)}</p>
            </section>
          ) : null}

          <section className="pro-panel">
            <h2 className="pro-h2">Devis du projet</h2>
            {d.quotes.length ? (
              <ul className="pro-list">
                {d.quotes.map((q) => (
                  <li key={q.id}>
                    <Link params={{ id: String(q.id) }} to="/pro/devis/$id">
                      {q.number}
                    </Link>
                    <Badge label={QUOTE_STATUS[q.status] ?? q.status} status={q.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-muted" style={{ margin: 0 }}>Aucune demande pour ce projet.</p>
            )}
          </section>
        </aside>
      </div>

      <Dialog onClose={() => setEdit(false)} open={edit} title="Modifier le projet">
        {error ? <Notice tone="error">{error}</Notice> : null}
        <ProjectForm
          busy={busy}
          initial={p}
          onSubmit={async (v) => {
            const r = await act(() =>
              updateProjectFn({
                data: { budget: opt(v.budget), client: opt(v.client), id: p.id, kind: opt(v.kind), location: opt(v.location), name: v.name ?? "", notes: opt(v.notes), target_date: opt(v.target_date) },
              }),
            );
            if (r) setEdit(false);
          }}
          submitLabel="Enregistrer"
        />
        <div className="pro-form-actions" style={{ marginTop: "1.5rem" }}>
          <button
            className="pro-link"
            onClick={async () => {
              const status = p.status === "archive" ? "en_cours" : "archive";
              const r = await act(() =>
                updateProjectFn({ data: { budget: opt(String(p.budget ?? "")), client: opt(String(p.client ?? "")), id: p.id, kind: opt(String(p.kind ?? "")), location: opt(String(p.location ?? "")), name: p.name, notes: opt(String(p.notes ?? "")), status, target_date: opt(String(p.target_date ?? "")) } }),
              );
              if (r) await router.navigate({ to: "/pro/projets" });
            }}
            type="button"
          >
            {p.status === "archive" ? "Désarchiver le projet" : "Archiver le projet"}
          </button>
        </div>
      </Dialog>

      <Dialog onClose={() => setSpace(false)} open={space} title="Ajouter un espace">
        {error ? <Notice tone="error">{error}</Notice> : null}
        <form
          className="pro-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            const r = await act(() => spaceFn({ data: { action: "add", name: v.name ?? "", projectId: p.id } }));
            if (r) setSpace(false);
          }}
          style={{ gridTemplateColumns: "1fr" }}
        >
          <label className="pro-field">
            <span className="pro-label">Nom de l'espace</span>
            <input list="pro-space-names" name="name" required />
            <datalist id="pro-space-names">
              {["Salon", "Salle à manger", "Cuisine", "Chambre parentale", "Chambre enfant", "Salle de bain", "Hall", "Réception", "Couloir", "Bureau", "Terrasse", "Jardin", "Façade", "Restaurant", "Lobby", "Chambres d'hôtel"].map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </label>
          <div className="pro-form-actions">
            <button className="pro-btn" disabled={busy} type="submit">
              Ajouter
            </button>
          </div>
        </form>
      </Dialog>

      <Dialog onClose={() => setQuote(false)} open={quote} title="Demande de devis global">
        {error ? <Notice tone="error">{error}</Notice> : null}
        <form
          className="pro-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const spaceIds = fd.getAll("space").map(Number);
            const r = await act(() => projectToQuoteFn({ data: { message: opt(String(fd.get("message") ?? "")), projectId: p.id, spaceIds } }));
            if (r) await router.navigate({ params: { id: String(r.id) }, to: "/pro/devis/$id" });
          }}
          style={{ gridTemplateColumns: "1fr" }}
        >
          <fieldset className="pro-field" style={{ border: 0, margin: 0, padding: 0 }}>
            <legend className="pro-label" style={{ marginBottom: "0.5rem" }}>
              Espaces à inclure
            </legend>
            {d.spaces
              .filter((s) => d.lines.some((l) => l.space_id === s.id))
              .map((s) => (
                <label className="pro-check" key={s.id}>
                  <input defaultChecked name="space" type="checkbox" value={s.id} />
                  <span>
                    {s.name} ({d.lines.filter((l) => l.space_id === s.id).reduce((t, l) => t + l.qty, 0)} pièce(s))
                  </span>
                </label>
              ))}
          </fieldset>
          <label className="pro-field">
            <span className="pro-label">Message pour votre conseiller</span>
            <textarea name="message" placeholder="Délais souhaités, adresse de livraison, variantes à chiffrer…" />
          </label>
          <div className="pro-form-actions">
            <button className="pro-btn" disabled={busy} type="submit">
              Envoyer la demande
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
