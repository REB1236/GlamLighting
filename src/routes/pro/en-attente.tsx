import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";

import { AuthLayout } from "@/components/glam/pro-auth";
import { getMe, logoutFn } from "@/lib/pro/auth.functions";

export const Route = createFileRoute("/pro/en-attente")({
  beforeLoad: async () => {
    const me = await getMe();
    if (!me) throw redirect({ to: "/pro/connexion" });
    if (me.user.status === "active") throw redirect({ to: "/pro" });
    return { me };
  },
  head: () => ({ meta: [{ title: "Compte en cours de validation | GLAM lighting" }, { name: "robots", content: "noindex" }] }),
  component: Pending,
});

function Pending() {
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const status = me.user.status;
  return (
    <AuthLayout text="Nous vérifions chaque demande pour réserver l'espace aux professionnels de l'aménagement." title="Merci pour votre demande">
      <p className="pro-kicker">Espace professionnel</p>
      <h1 className="pro-title">
        {status === "pending" ? "Compte en cours de validation" : status === "rejected" ? "Demande non retenue" : "Compte suspendu"}
      </h1>
      <p className="pro-lead">
        {status === "pending"
          ? `Bonjour ${me.user.first_name}, l'équipe GLAM étudie votre demande pour ${me.company?.name ?? "votre entreprise"}. Vous recevrez l'accès dès sa validation, en général sous un jour ouvré.`
          : "Pour toute question, contactez le showroom au 05 37 67 02 62 ou à contact@glamlighting.ma."}
      </p>
      <div className="pro-form-actions" style={{ marginTop: "2rem" }}>
        <a className="pro-btn-ghost" href="tel:+212537670262">
          Appeler le showroom
        </a>
        <button
          className="pro-link"
          onClick={async () => {
            await logoutFn();
            await router.navigate({ to: "/pro/connexion" });
          }}
          type="button"
        >
          Se déconnecter
        </button>
      </div>
    </AuthLayout>
  );
}
