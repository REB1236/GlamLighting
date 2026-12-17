import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { z } from "zod";

import { AuthLayout } from "@/components/glam/pro-auth";
import { formValues, Notice, useAction } from "@/components/glam/pro-ui";
import { getMe, loginFn } from "@/lib/pro/auth.functions";

export const Route = createFileRoute("/pro/connexion")({
  validateSearch: z.object({ next: z.string().optional().catch(undefined) }),
  beforeLoad: async () => {
    const me = await getMe();
    if (me?.user.status === "active") throw redirect({ to: "/pro" });
  },
  head: () => ({ meta: [{ title: "Connexion · Espace pro | GLAM lighting" }, { name: "robots", content: "noindex" }] }),
  component: Login,
});

function Login() {
  const { next } = Route.useSearch();
  const router = useRouter();
  const { act, busy, error } = useAction();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    const r = await act(() => loginFn({ data: { email: v.email ?? "", password: v.password ?? "" } }), { refresh: false });
    if (!r) return;
    if (r.status !== "active") await router.navigate({ to: "/pro/en-attente" });
    else window.location.assign(next && next.startsWith("/pro") ? next : "/pro");
  }

  return (
    <AuthLayout text="Projets, sélections par espace, tarifs professionnels, fiches techniques et suivi de vos commandes, avec votre conseiller GLAM." title="Pour les architectes, décorateurs et promoteurs">
      <p className="pro-kicker">GLAM lighting · Rabat</p>
      <h1 className="pro-title">Connexion</h1>
      <p className="pro-lead">Accédez à votre espace professionnel.</p>
      <form className="pro-form" onSubmit={submit} style={{ gridTemplateColumns: "1fr" }}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <label className="pro-field">
          <span className="pro-label">Adresse e-mail</span>
          <input autoComplete="email" inputMode="email" name="email" required type="email" />
        </label>
        <label className="pro-field">
          <span className="pro-label">Mot de passe</span>
          <input autoComplete="current-password" name="password" required type="password" />
        </label>
        <div className="pro-form-actions">
          <button className="pro-btn" disabled={busy} type="submit">
            {busy ? "Connexion…" : "Se connecter"}
          </button>
        </div>
        <p className="pro-small pro-muted" style={{ margin: 0 }}>
          Mot de passe oublié ? Équipe GLAM : demandez au gérant un lien de nouveau mot de passe. Clients professionnels : contactez votre conseiller ou
          écrivez à <a href="mailto:contact@glamlighting.ma?subject=Espace%20pro%20%3A%20mot%20de%20passe">contact@glamlighting.ma</a>.
        </p>
      </form>
      <p className="pro-auth-alt">
        Pas encore de compte ? <a href="/pro/inscription">Demander un accès professionnel</a>
      </p>
    </AuthLayout>
  );
}
