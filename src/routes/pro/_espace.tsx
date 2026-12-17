import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { ProShell } from "@/components/glam/pro-shell";
import { getMe } from "@/lib/pro/auth.functions";

export const Route = createFileRoute("/pro/_espace")({
  beforeLoad: async ({ location }) => {
    const me = await getMe();
    if (!me) throw redirect({ search: { next: location.href }, to: "/pro/connexion" });
    if (me.user.status !== "active") throw redirect({ to: "/pro/en-attente" });
    return { me };
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: Layout,
});

function Layout() {
  const { me } = Route.useRouteContext();
  return (
    <ProShell me={me}>
      <Outlet />
    </ProShell>
  );
}
