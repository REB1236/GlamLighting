import { createFileRoute, redirect } from "@tanstack/react-router";

import { AuthLayout } from "@/components/glam/pro-auth";
import { formValues, Notice, useAction } from "@/components/glam/pro-ui";
import { setupAdminFn, setupStatusFn } from "@/lib/pro/auth.functions";

export const Route = createFileRoute("/pro/installation")({
  beforeLoad: async () => {
    const s = await setupStatusFn();
    if (!s.needed) throw redirect({ to: "/pro/connexion" });
  },
  head: () => ({ meta: [{ title: "Installation · Espace pro | GLAM lighting" }, { name: "robots", content: "noindex" }] }),
  component: Setup,
});

function Setup() {
  const { act, busy, error } = useAction();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    const r = await act(
      () => setupAdminFn({ data: { code: v.code ?? "", email: v.email ?? "", first_name: v.first_name ?? "", last_name: v.last_name ?? "", password: v.password ?? "" } }),
      { refresh: false },
    );
    if (r) window.location.assign("/pro/admin");
  }
  return (
    <AuthLayout text="Ce compte administre l'espace professionnel : validation des comptes, tarifs, devis et commandes." title="Premier compte administrateur">
      <h1 className="pro-title">Installation</h1>
      <p className="pro-lead">Saisissez le code d'installation fourni avec la plateforme. Il ne sert qu'une fois.</p>
      <form className="pro-form" onSubmit={submit}>
        {error ? <div className="pro-field-wide"><Notice tone="error">{error}</Notice></div> : null}
        <label className="pro-field pro-field-wide">
          <span className="pro-label">Code d'installation</span>
          <input autoComplete="off" name="code" required />
        </label>
        <label className="pro-field">
          <span className="pro-label">Prénom</span>
          <input name="first_name" required />
        </label>
        <label className="pro-field">
          <span className="pro-label">Nom</span>
          <input name="last_name" required />
        </label>
        <label className="pro-field pro-field-wide">
          <span className="pro-label">Adresse e-mail</span>
          <input autoComplete="email" name="email" required type="email" />
        </label>
        <label className="pro-field pro-field-wide">
          <span className="pro-label">Mot de passe</span>
          <input autoComplete="new-password" minLength={10} name="password" required type="password" />
          <span className="pro-hint">10 caractères minimum, lettres et chiffres.</span>
        </label>
        <div className="pro-form-actions">
          <button className="pro-btn" disabled={busy} type="submit">
            Créer le compte administrateur
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
