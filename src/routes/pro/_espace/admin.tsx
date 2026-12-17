import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { entryFor } from "@/components/glam/admin-nav";
import { TableSort } from "@/components/glam/table-sort";
import { can, isStaff } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin")({
  beforeLoad: ({ context, location }) => {
    const role = context.me.user.role;
    if (!isStaff(role)) throw redirect({ to: "/pro" });
    const entry = entryFor(location.pathname);
    if (entry && !can(role, entry.area)) throw redirect({ to: "/pro/admin" });
  },
  component: AdminLayout,
});

function AdminLayout() {
  return (
    <>
      <Outlet />
      <TableSort />
    </>
  );
}
