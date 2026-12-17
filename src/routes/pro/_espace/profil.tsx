import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { fmtDate, formValues, Notice, opt, PageHead, useAction } from "@/components/glam/pro-ui";
import { changePasswordFn, companyProfileFn, updateProfileFn } from "@/lib/pro/auth.functions";

export const Route = createFileRoute("/pro/_espace/profil")({
  loader: () => companyProfileFn(),
  head: () => ({ meta: [{ title: "Profil · Espace pro | GLAM lighting" }] }),
  component: Profile,
});

function Profile() {
  const { company: c, user: u } = Route.useLoaderData();
  const [saved, setSaved] = useState<string | null>(null);
  const { act, busy, error } = useAction();
  const s = (v: unknown) => (v == null ? "" : String(v));
  return (
    <>
      <PageHead kicker="Compte" lead={c ? `Membre depuis le ${fmtDate(s(c.created_at))}` : undefined} title="Profil entreprise" />
      {saved ? <Notice tone="ok">{saved}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="pro-grid-2">
        <section className="pro-panel">
          <form
            className="pro-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const v = formValues(e.currentTarget);
              const r = await act(() =>
                updateProfileFn({
                  data: {
                    address: opt(v.address),
                    city: opt(v.city),
                    company: opt(v.company),
                    description: opt(v.description),
                    first_name: v.first_name ?? "",
                    ice: opt(v.ice),
                    job_title: opt(v.job_title),
                    last_name: v.last_name ?? "",
                    phone: opt(v.phone),
                    website: opt(v.website),
                  },
                }),
              );
              if (r) setSaved("Profil enregistré.");
            }}
          >
            <h2 className="pro-h2 pro-field-wide">Vous</h2>
            <label className="pro-field">
              <span className="pro-label">Prénom</span>
              <input defaultValue={u.first_name} name="first_name" required />
            </label>
            <label className="pro-field">
              <span className="pro-label">Nom</span>
              <input defaultValue={u.last_name} name="last_name" required />
            </label>
            <label className="pro-field">
              <span className="pro-label">Fonction</span>
              <input defaultValue={u.job_title ?? ""} name="job_title" />
            </label>
            <label className="pro-field">
              <span className="pro-label">Téléphone</span>
              <input defaultValue={u.phone ?? ""} name="phone" type="tel" />
            </label>
            <p className="pro-field-wide pro-small pro-muted" style={{ margin: 0 }}>
              E-mail de connexion : {u.email}
            </p>
            {c ? (
              <>
                <h2 className="pro-h2 pro-field-wide" style={{ marginTop: "1rem" }}>
                  Entreprise
                </h2>
                <label className="pro-field pro-field-wide">
                  <span className="pro-label">Raison sociale</span>
                  <input defaultValue={s(c.name)} name="company" required />
                </label>
                <label className="pro-field">
                  <span className="pro-label">Activité</span>
                  <input defaultValue={s(c.activity)} disabled />
                </label>
                <label className="pro-field">
                  <span className="pro-label">ICE</span>
                  <input defaultValue={s(c.ice)} name="ice" />
                </label>
                <label className="pro-field pro-field-wide">
                  <span className="pro-label">Adresse</span>
                  <input defaultValue={s(c.address)} name="address" />
                </label>
                <label className="pro-field">
                  <span className="pro-label">Ville</span>
                  <input defaultValue={s(c.city)} name="city" />
                </label>
                <label className="pro-field">
                  <span className="pro-label">Site web</span>
                  <input defaultValue={s(c.website)} name="website" />
                </label>
                <label className="pro-field pro-field-wide">
                  <span className="pro-label">Présentation</span>
                  <textarea defaultValue={s(c.description)} name="description" />
                </label>
              </>
            ) : null}
            <div className="pro-form-actions">
              <button className="pro-btn" disabled={busy} type="submit">
                Enregistrer
              </button>
            </div>
          </form>
        </section>
        <section className="pro-panel">
          <h2 className="pro-h2">Mot de passe</h2>
          <form
            className="pro-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const v = formValues(form);
              const r = await act(() => changePasswordFn({ data: { current: v.current ?? "", next: v.next ?? "" } }));
              if (r) {
                setSaved("Mot de passe modifié. Vos autres sessions ont été fermées.");
                form.reset();
              }
            }}
            style={{ gridTemplateColumns: "1fr" }}
          >
            <label className="pro-field">
              <span className="pro-label">Mot de passe actuel</span>
              <input autoComplete="current-password" name="current" required type="password" />
            </label>
            <label className="pro-field">
              <span className="pro-label">Nouveau mot de passe</span>
              <input autoComplete="new-password" minLength={10} name="next" required type="password" />
              <span className="pro-hint">10 caractères minimum, lettres et chiffres.</span>
            </label>
            <div className="pro-form-actions">
              <button className="pro-btn-ghost" disabled={busy} type="submit">
                Changer le mot de passe
              </button>
            </div>
          </form>
          <p className="pro-small pro-muted" style={{ marginTop: "1.5rem" }}>
            Pour ajouter un collaborateur, faites-lui créer un compte avec la même raison sociale : votre conseiller le rattachera à votre entreprise.
          </p>
        </section>
      </div>
    </>
  );
}
