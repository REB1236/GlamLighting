import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { AuthLayout } from "@/components/glam/pro-auth";
import { formValues, Notice, useAction } from "@/components/glam/pro-ui";
import { resetInfoFn, resetPasswordFn } from "@/lib/admin/staff.functions";

/** One-time link sent by the manager to a team member who forgot the password. */
export const Route = createFileRoute("/pro/mot-de-passe")({
  validateSearch: z.object({ t: z.string().regex(/^[0-9a-f]{64}$/).optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ t: search.t }),
  loader: ({ deps }) => (deps.t ? resetInfoFn({ data: { t: deps.t } }) : null),
  head: () => ({ meta: [{ title: "Nouveau mot de passe · GLAM lighting" }, { name: "robots", content: "noindex" }] }),
  component: ResetPassword,
});

function ResetPassword() {
  const info = Route.useLoaderData();
  const { t } = Route.useSearch();
  const { act, busy, error } = useAction();
  if (!info || !t)
    return (
      <AuthLayout text="Les liens de nouveau mot de passe sont valables 48 heures et ne servent qu'une fois." title="Équipe GLAM">
        <h1 className="pro-title">Lien expiré</h1>
        <p className="pro-lead">Ce lien n'est plus valable. Demandez au gérant de vous en envoyer un nouveau.</p>
        <Link className="pro-btn-line" to="/pro/connexion">
          Se connecter
        </Link>
      </AuthLayout>
    );
  return (
    <AuthLayout text="Le lien ne sert qu'une fois." title="Nouveau mot de passe">
      <h1 className="pro-title">Bonjour {info.first_name}</h1>
      <p className="pro-lead">
        Choisissez votre nouveau mot de passe. Votre identifiant : <strong>{info.email}</strong>
      </p>
      <form
        className="pro-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const v = formValues(e.currentTarget);
          if (v.password !== v.confirm) return;
          const r = await act(() => resetPasswordFn({ data: { password: v.password ?? "", t } }), { refresh: false });
          if (r) window.location.assign("/pro/admin");
        }}
      >
        {error ? (
          <div className="pro-field-wide">
            <Notice tone="error">{error}</Notice>
          </div>
        ) : null}
        <label className="pro-field pro-field-wide">
          <span className="pro-label">Nouveau mot de passe</span>
          <input autoComplete="new-password" minLength={10} name="password" required type="password" />
          <span className="pro-hint">10 caractères minimum, lettres et chiffres.</span>
        </label>
        <label className="pro-field pro-field-wide">
          <span className="pro-label">Confirmer</span>
          <input autoComplete="new-password" minLength={10} name="confirm" required type="password" />
        </label>
        <div className="pro-form-actions">
          <button className="pro-btn" disabled={busy} type="submit">
            Enregistrer et me connecter
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
