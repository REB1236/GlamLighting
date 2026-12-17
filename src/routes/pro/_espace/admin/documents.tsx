import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { type DocumentMeta, uploadDocumentFile } from "@/components/glam/uploads";
import { Empty, fmtDate, fmtSize, formValues, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { adminDocumentsFn, deleteDocumentFn, saveLinkDocumentFn } from "@/lib/pro/admin.functions";
import { DOC_KINDS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/admin/documents")({
  loader: () => adminDocumentsFn(),
  head: () => ({ meta: [{ title: "Documents · Administration | GLAM lighting" }] }),
  component: Docs,
});

const TIERS = { partner: "Tous les partenaires", premium: "Premium et Signature", signature: "Signature uniquement" };

function Docs() {
  const list = Route.useLoaderData();
  const router = useRouter();
  const [mode, setMode] = useState<"file" | "link">("file");
  const [msg, setMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const { act, busy, error } = useAction();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setMsg(null);
    if (mode === "link") {
      const v = formValues(formEl);
      const r = await act(() =>
        saveLinkDocumentFn({
          data: { brand: v.brand, kind: v.kind as "fiche", min_tier: v.min_tier as "partner", productRef: v.productRef, title: v.title ?? "", url: v.url ?? "" },
        }),
      );
      if (r) {
        setMsg("Lien ajouté.");
        formEl.reset();
      }
      return;
    }
    const v = formValues(formEl);
    const file = (formEl.elements.namedItem("file") as HTMLInputElement | null)?.files?.[0];
    if (!file) {
      setMsg("Choisissez un fichier.");
      return;
    }
    setSending(true);
    try {
      await uploadDocumentFile(file, {
        brand: v.brand,
        kind: v.kind as DocumentMeta["kind"],
        min_tier: v.min_tier as DocumentMeta["min_tier"],
        productRef: v.productRef,
        title: v.title,
      });
      setMsg("Document ajouté.");
      formEl.reset();
      await router.invalidate();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Envoi impossible");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <PageHead
        kicker="Médiathèque"
        lead="Ajoutez plans DWG, modèles BIM, fichiers IES, notices, certifications et catalogues. Les fiches techniques déjà présentes dans le catalogue sont listées automatiquement dans la bibliothèque."
        title="Documents"
      />
      <div className="pro-grid-2">
        <section className="pro-panel">
          <div className="pro-chips" style={{ marginBottom: "1rem" }}>
            <button aria-pressed={mode === "file"} onClick={() => setMode("file")} type="button">
              Fichier
            </button>
            <button aria-pressed={mode === "link"} onClick={() => setMode("link")} type="button">
              Lien vers le site du fabricant
            </button>
          </div>
          {msg ? <Notice tone="ok">{msg}</Notice> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <form className="pro-form" onSubmit={submit}>
            <label className="pro-field pro-field-wide">
              <span className="pro-label">Titre</span>
              <input name="title" placeholder="Ex. Nappe C3, plan DWG" required />
            </label>
            <label className="pro-field">
              <span className="pro-label">Type</span>
              <select name="kind">
                {Object.entries(DOC_KINDS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="pro-field">
              <span className="pro-label">Visible par</span>
              <select name="min_tier">
                {Object.entries(TIERS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="pro-field">
              <span className="pro-label">Référence produit (facultatif)</span>
              <input name="productRef" placeholder="Référence ou numéro de fiche" />
            </label>
            <label className="pro-field">
              <span className="pro-label">Marque</span>
              <input name="brand" placeholder="Masiero, Slamp, Eglo…" />
            </label>
            {mode === "file" ? (
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Fichier (25 Mo maximum)</span>
                <input name="file" required type="file" />
              </label>
            ) : (
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Lien</span>
                <input name="url" placeholder="https://" required type="url" />
              </label>
            )}
            <div className="pro-form-actions">
              <button className="pro-btn" disabled={busy || sending} type="submit">
                {sending ? "Envoi…" : "Ajouter"}
              </button>
            </div>
          </form>
        </section>
        <section className="pro-panel">
          <h2 className="pro-h2">Documents ajoutés</h2>
          {list.length ? (
            <ul className="pro-list">
              {list.map((doc) => (
                <li key={doc.id}>
                  <span className="pro-list-main">
                    <a href={doc.url ?? `/pro/api/fichier/doc-${doc.id}`} rel="noreferrer" target="_blank">
                      {doc.title}
                    </a>
                    <span className="pro-list-meta">
                      {DOC_KINDS[doc.kind] ?? doc.kind} · {doc.brand ?? ""}
                      {doc.product ? ` · ${doc.product}` : ""} · {TIERS[doc.min_tier as keyof typeof TIERS]} · {fmtDate(doc.created_at)}
                      {doc.size ? ` · ${fmtSize(doc.size)}` : ""}
                    </span>
                  </span>
                  <button className="pro-link pro-link-danger" onClick={() => window.confirm("Supprimer ce document ?") && act(() => deleteDocumentFn({ data: { id: doc.id } }))} type="button">
                    Supprimer
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Aucun document ajouté" />
          )}
        </section>
      </div>
    </>
  );
}
