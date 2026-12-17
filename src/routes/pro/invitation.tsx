import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { AuthLayout } from "@/components/glam/pro-auth";
import { formValues, Notice, useAction } from "@/components/glam/pro-ui";
import { acceptInviteFn, inviteInfoFn } from "@/lib/admin/staff.functions";
import { ROLE_LABEL, type StaffRole } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/invitation")({
  validateSearch: z.object({ t: z.string().regex(/^[0-9a-f]{64}$/).optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ t: search.t }),
  loader: ({ deps }) => (deps.t ? inviteInfoFn({ data: { t: deps.t } }) : null),
  head: () => ({ meta: [{ title: "Invitation · GLAM lighting" }, { name: "robots", content: "noindex" }] }),
  component: Invitation,
});

function Invitation() {
  const info = Route.useLoaderData();
  const { t } = Route.useSearch();
  const { act, busy, error } = useAction();
  if (!info || !t)
    return (
      <AuthLayout text="Les invitations sont valables 7 jours et ne servent qu'une fois." title="Équipe GLAM">
        <h1 className="pro-title">Invitation expirée</h1>
        <p className="pro-lead">Ce lien n'est plus valable. Demandez au gérant de vous envoyer une nouvelle invitation.</p>
        <Link className="pro-btn-line" to="/pro/connexion">
          Se connecter
        </Link>
      </AuthLayout>
    );
  return (
    <AuthLayout text={ROLE_LABEL[info.role as StaffRole] ?? ""} title="Bienvenue dans l'équipe GLAM">
      <h1 className="pro-title">Bonjour {info.first_name}</h1>
      <p className="pro-lead">
        Choisissez votre mot de passe pour accéder au back-office. Votre identifiant : <strong>{info.email}</strong>
      </p>
      <form
        className="pro-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const v = formValues(e.currentTarget);
          if (v.password !== v.confirm) return;
          const r = await act(() => acceptInviteFn({ data: { password: v.password ?? "", t } }), { refresh: false });
          if (r) window.location.assign("/pro/admin");
        }}
      >
        {error ? (
          <div className="pro-field-wide">
            <Notice tone="error">{error}</Notice>
          </div>
        ) : null}
        <label className="pro-field pro-field-wide">
          <span className="pro-label">Mot de passe</span>
          <input autoComplete="new-password" minLength={10} name="password" required type="password" />
          <span className="pro-hint">10 caractères minimum, lettres et chiffres.</span>
        </label>
        <label className="pro-field pro-field-wide">
          <span className="pro-label">Confirmer</span>
          <input autoComplete="new-password" minLength={10} name="confirm" required type="password" />
        </label>
        <div className="pro-form-actions">
          <button className="pro-btn" disabled={busy} type="submit">
            Activer mon accès
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
