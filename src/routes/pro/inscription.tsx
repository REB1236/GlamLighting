import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { AuthLayout } from "@/components/glam/pro-auth";
import { formValues, Notice, opt, useAction } from "@/components/glam/pro-ui";
import { ACTIVITIES, getMe, registerFn } from "@/lib/pro/auth.functions";

export const Route = createFileRoute("/pro/inscription")({
  beforeLoad: async () => {
    const me = await getMe();
    if (me?.user.status === "active") throw redirect({ to: "/pro" });
    if (me) throw redirect({ to: "/pro/en-attente" });
  },
  head: () => ({ meta: [{ title: "Demande d'accès · Espace pro | GLAM lighting" }, { name: "robots", content: "noindex" }] }),
  component: Register,
});

function Register() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [first, setFirst] = useState<Record<string, string>>({});
  const { act, busy, error, setError } = useAction();

  function next(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    if ((v.password ?? "") !== (v.password2 ?? "")) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setError(null);
    setFirst(v);
    setStep(2);
    window.scrollTo({ top: 0 });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = { ...first, ...formValues(e.currentTarget) };
    const r = await act(
      () =>
        registerFn({
          data: {
            activity: v.activity as (typeof ACTIVITIES)[number],
            address: opt(v.address),
            city: v.city ?? "",
            company: v.company ?? "",
            consent: v.consent === "on" ? true : (false as unknown as true),
            country: opt(v.country),
            description: opt(v.description),
            email: v.email ?? "",
            first_name: v.first_name ?? "",
            ice: opt(v.ice),
            job_title: v.job_title ?? "",
            last_name: v.last_name ?? "",
            password: v.password ?? "",
            phone: v.phone ?? "",
            website: opt(v.website),
          },
        }),
      { refresh: false },
    );
    if (r) await router.navigate({ to: "/pro/en-attente" });
  }

  return (
    <AuthLayout
      image="/assets/glam/brand-ipm.jpg"
      text="Chaque demande est vérifiée par l'équipe GLAM. Une fois votre compte validé, vous accédez aux tarifs professionnels et à votre conseiller."
      title="Rejoindre le programme professionnel"
    >
      <p className="pro-kicker">Étape {step} sur 2</p>
      <h1 className="pro-title">{step === 1 ? "Vos coordonnées" : "Votre entreprise"}</h1>
      <div aria-hidden="true" className="pro-steps-inline">
        <span data-on="true" />
        <span data-on={step === 2} />
      </div>
      {error ? <div style={{ marginTop: "1.5rem" }}><Notice tone="error">{error}</Notice></div> : null}
      {step === 1 ? (
        <form className="pro-form" key="s1" onSubmit={next}>
          <label className="pro-field">
            <span className="pro-label">Prénom</span>
            <input autoComplete="given-name" defaultValue={first.first_name} name="first_name" required />
          </label>
          <label className="pro-field">
            <span className="pro-label">Nom</span>
            <input autoComplete="family-name" defaultValue={first.last_name} name="last_name" required />
          </label>
          <label className="pro-field">
            <span className="pro-label">Fonction</span>
            <input autoComplete="organization-title" defaultValue={first.job_title} name="job_title" placeholder="Architecte associé, directeur de projet…" required />
          </label>
          <label className="pro-field">
            <span className="pro-label">Téléphone</span>
            <input autoComplete="tel" defaultValue={first.phone} inputMode="tel" name="phone" placeholder="+212 6…" required type="tel" />
          </label>
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Adresse e-mail professionnelle</span>
            <input autoComplete="email" defaultValue={first.email} name="email" required type="email" />
          </label>
          <label className="pro-field">
            <span className="pro-label">Mot de passe</span>
            <input autoComplete="new-password" minLength={10} name="password" required type="password" />
            <span className="pro-hint">10 caractères minimum, lettres et chiffres.</span>
          </label>
          <label className="pro-field">
            <span className="pro-label">Confirmer le mot de passe</span>
            <input autoComplete="new-password" minLength={10} name="password2" required type="password" />
          </label>
          <div className="pro-form-actions">
            <button className="pro-btn" type="submit">
              Continuer
            </button>
          </div>
        </form>
      ) : (
        <form className="pro-form" key="s2" onSubmit={submit}>
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Raison sociale</span>
            <input autoComplete="organization" name="company" required />
          </label>
          <label className="pro-field">
            <span className="pro-label">Activité</span>
            <select defaultValue="" name="activity" required>
              <option disabled value="">
                Choisir
              </option>
              {ACTIVITIES.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label className="pro-field">
            <span className="pro-label">ICE (facultatif)</span>
            <input inputMode="numeric" name="ice" />
          </label>
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Adresse</span>
            <input autoComplete="street-address" name="address" />
          </label>
          <label className="pro-field">
            <span className="pro-label">Ville</span>
            <input autoComplete="address-level2" name="city" required />
          </label>
          <label className="pro-field">
            <span className="pro-label">Pays</span>
            <input autoComplete="country-name" defaultValue="Maroc" name="country" />
          </label>
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Site web ou Instagram (facultatif)</span>
            <input name="website" placeholder="https://" />
          </label>
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Votre activité en quelques mots (facultatif)</span>
            <textarea name="description" placeholder="Types de projets, réalisations récentes, volume annuel…" />
          </label>
          <label className="pro-check pro-field-wide">
            <input name="consent" required type="checkbox" />
            <span>
              J'accepte que GLAM lighting utilise ces informations pour vérifier mon compte et suivre mes demandes. Vous pouvez demander leur
              modification ou leur suppression à contact@glamlighting.ma.
            </span>
          </label>
          <div className="pro-form-actions">
            <button className="pro-btn" disabled={busy} type="submit">
              {busy ? "Envoi…" : "Envoyer ma demande"}
            </button>
            <button className="pro-link" onClick={() => setStep(1)} type="button">
              Retour
            </button>
          </div>
        </form>
      )}
      <p className="pro-auth-alt">
        Déjà inscrit ? <a href="/pro/connexion">Se connecter</a>
      </p>
    </AuthLayout>
  );
}
