import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Badge, Empty, formValues, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { advisorsFn, saveAdvisorFn } from "@/lib/pro/admin.functions";

export const Route = createFileRoute("/pro/_espace/admin/conseillers")({
  loader: () => advisorsFn(),
  head: () => ({ meta: [{ title: "Conseillers · Administration | GLAM lighting" }] }),
  component: Advisors,
});

type A = Awaited<ReturnType<typeof advisorsFn>>[number];

function AdvisorForm({ a, onDone }: { a?: A; onDone: () => void }) {
  const { act, busy, error } = useAction();
  return (
    <form
      className="pro-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        const r = await act(() =>
          saveAdvisorFn({ data: { active: v.active === "on", email: v.email, id: a?.id, name: v.name ?? "", phone: v.phone, title: v.title, whatsapp: v.whatsapp } }),
        );
        if (r) onDone();
      }}
    >
      {error ? <div className="pro-field-wide"><Notice tone="error">{error}</Notice></div> : null}
      <label className="pro-field">
        <span className="pro-label">Nom</span>
        <input defaultValue={a?.name} name="name" required />
      </label>
      <label className="pro-field">
        <span className="pro-label">Fonction</span>
        <input defaultValue={a?.title ?? ""} name="title" placeholder="Conseiller projets" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Téléphone</span>
        <input defaultValue={a?.phone ?? ""} name="phone" type="tel" />
      </label>
      <label className="pro-field">
        <span className="pro-label">WhatsApp (format international)</span>
        <input defaultValue={a?.whatsapp ?? ""} name="whatsapp" placeholder="2126…" />
      </label>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">E-mail</span>
        <input defaultValue={a?.email ?? ""} name="email" type="email" />
      </label>
      <label className="pro-check">
        <input defaultChecked={a ? Boolean(a.active) : true} name="active" type="checkbox" />
        <span>Actif</span>
      </label>
      <div className="pro-form-actions">
        <button className="pro-btn" disabled={busy} type="submit">
          Enregistrer
        </button>
      </div>
    </form>
  );
}

function Advisors() {
  const list = Route.useLoaderData();
  const [edit, setEdit] = useState<number | "new" | null>(list.length ? null : "new");
  return (
    <>
      <PageHead kicker="Administration" lead="Le conseiller attribué apparaît dans l'espace du client, avec ses boutons WhatsApp, appel et e-mail." title="Conseillers commerciaux">
        <button className="pro-btn" onClick={() => setEdit("new")} type="button">
          Ajouter un conseiller
        </button>
      </PageHead>
      {edit === "new" ? (
        <section className="pro-panel" style={{ marginBottom: "1.5rem" }}>
          <h2 className="pro-h2">Nouveau conseiller</h2>
          <AdvisorForm onDone={() => setEdit(null)} />
        </section>
      ) : null}
      {list.length ? (
        list.map((a) => (
          <section className="pro-panel" key={a.id}>
            {edit === a.id ? (
              <AdvisorForm a={a} onDone={() => setEdit(null)} />
            ) : (
              <div className="pro-panel-head" style={{ marginBottom: 0 }}>
                <span className="pro-list-main">
                  <span className="pro-list-title" style={{ fontFamily: "var(--g-serif)", fontSize: "1.4rem" }}>{a.name}</span>
                  <span className="pro-list-meta">{[a.title, a.phone, a.email, a.whatsapp ? `WhatsApp +${a.whatsapp}` : null].filter(Boolean).join(" · ")}</span>
                  <span className="pro-list-meta">{a.clients} client(s)</span>
                </span>
                <span className="pro-head-actions">
                  {!a.active ? <Badge label="Inactif" status="suspended" /> : null}
                  <button className="pro-btn-line" onClick={() => setEdit(a.id)} type="button">
                    Modifier
                  </button>
                </span>
              </div>
            )}
          </section>
        ))
      ) : edit !== "new" ? (
        <Empty title="Aucun conseiller" />
      ) : null}
    </>
  );
}
