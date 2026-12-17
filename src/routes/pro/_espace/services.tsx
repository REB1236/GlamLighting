import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Badge, fmtDate, formValues, Notice, opt, PageHead, useAction } from "@/components/glam/pro-ui";
import { SERVICE_KINDS, SERVICE_STATUS, serviceRequestFn, servicesFn } from "@/lib/pro/pro.functions";

type Kind = keyof typeof SERVICE_KINDS;

export const Route = createFileRoute("/pro/_espace/services")({
  validateSearch: z.object({ type: z.string().max(20).optional().catch(undefined) }),
  loader: () => servicesFn(),
  head: () => ({ meta: [{ title: "Services · Espace pro | GLAM lighting" }] }),
  component: Services,
});

const TEXT: Record<Kind, string> = {
  accompagnement: "Un interlocuteur GLAM suit votre projet architectural, de la conception à la pose.",
  budget: "Une enveloppe chiffrée par espace, à partir de vos plans ou d'une liste de pièces.",
  etude: "Implantation et niveaux d'éclairement à partir de vos plans.",
  prix: "Un tarif sur mesure pour une quantité, une finition spéciale ou un projet.",
  rdv: "Découvrir les pièces au showroom d'Agdal avec votre conseiller.",
  selection: "Une proposition de luminaires adaptée à votre ambiance et à votre budget.",
  technique: "Compatibilité, variation, IP, fichiers DWG, BIM ou IES.",
};

function Services() {
  const { requests, projects } = Route.useLoaderData();
  const s = Route.useSearch();
  const [kind, setKind] = useState<Kind>(s.type && s.type in SERVICE_KINDS ? (s.type as Kind) : "etude");
  const [sent, setSent] = useState(false);
  const { act, busy, error } = useAction();

  return (
    <>
      <PageHead kicker="Services professionnels" lead="Votre demande arrive directement chez votre conseiller, qui vous répond ici et par téléphone." title="Services" />
      <div className="pro-grid-2">
        <section className="pro-panel">
          <h2 className="pro-h2">Nouvelle demande</h2>
          <div className="pro-chips" role="group" style={{ marginBottom: "1rem" }}>
            {(Object.keys(SERVICE_KINDS) as Kind[]).map((k) => (
              <button aria-pressed={kind === k} key={k} onClick={() => { setKind(k); setSent(false); }} type="button">
                {SERVICE_KINDS[k]}
              </button>
            ))}
          </div>
          <p className="pro-muted">{TEXT[kind]}</p>
          {sent ? <Notice tone="ok">Demande envoyée. Votre conseiller revient vers vous rapidement.</Notice> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <form
            className="pro-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const v = formValues(form);
              const r = await act(() =>
                serviceRequestFn({ data: { kind, message: v.message ?? "", preferred_date: opt(v.date), projectId: v.project ? Number(v.project) : undefined } }),
              );
              if (r) {
                setSent(true);
                form.reset();
              }
            }}
          >
            <label className="pro-field">
              <span className="pro-label">Projet concerné</span>
              <select name="project">
                <option value="">Aucun</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="pro-field">
              <span className="pro-label">{kind === "rdv" ? "Date et heure souhaitées" : "Échéance souhaitée"}</span>
              <input name="date" type={kind === "rdv" ? "datetime-local" : "date"} />
            </label>
            <label className="pro-field pro-field-wide">
              <span className="pro-label">Votre besoin</span>
              <textarea name="message" placeholder="Surface, nombre d'espaces, ambiance, contraintes, budget…" required />
            </label>
            <div className="pro-form-actions">
              <button className="pro-btn" disabled={busy} type="submit">
                Envoyer la demande
              </button>
              {kind !== "rdv" ? (
                <span className="pro-small pro-muted">Vos plans peuvent être joints dans le projet concerné.</span>
              ) : null}
            </div>
          </form>
        </section>
        <section className="pro-panel">
          <h2 className="pro-h2">Mes demandes</h2>
          {requests.length ? (
            <ul className="pro-list">
              {requests.map((r) => (
                <li key={r.id} style={{ alignItems: "flex-start", flexDirection: "column" }}>
                  <span style={{ display: "flex", justifyContent: "space-between", gap: "1rem", width: "100%" }}>
                    <span className="pro-list-title">{SERVICE_KINDS[r.kind as Kind] ?? r.kind}</span>
                    <Badge label={SERVICE_STATUS[r.status] ?? r.status} status={r.status} />
                  </span>
                  <span className="pro-list-meta">
                    {fmtDate(r.created_at)}
                    {r.project ? ` · ${r.project}` : ""}
                  </span>
                  <span className="pro-small">{r.message}</span>
                  {r.admin_reply ? (
                    <span className="pro-notice pro-notice-ok" style={{ margin: "0.4rem 0 0", width: "100%" }}>
                      {r.admin_reply}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="pro-muted" style={{ margin: 0 }}>Aucune demande pour l'instant.</p>
          )}
        </section>
      </div>
    </>
  );
}
