import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

import { Empty, fmtDate, PageHead, useAction } from "@/components/glam/pro-ui";
import { notificationsFn, readNotificationsFn } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/notifications")({
  loader: () => notificationsFn(),
  head: () => ({ meta: [{ title: "Notifications · Espace pro | GLAM lighting" }] }),
  component: Notes,
});

function Notes() {
  const list = Route.useLoaderData();
  const { act } = useAction();
  const unread = list.some((n) => !n.read_at);
  useEffect(() => {
    if (unread) {
      const t = window.setTimeout(() => void act(() => readNotificationsFn()), 1500);
      return () => window.clearTimeout(t);
    }
  }, [unread]);
  return (
    <>
      <PageHead kicker="Activité" title="Notifications" />
      {list.length ? (
        <section className="pro-panel">
          <ul className="pro-list">
            {list.map((n) => (
              <li key={n.id}>
                <span className="pro-list-main">
                  {n.link ? <a href={n.link}>{n.title}</a> : <span className="pro-list-title">{n.title}</span>}
                  {n.body ? <span className="pro-small">{n.body}</span> : null}
                  <span className="pro-list-meta">{fmtDate(n.created_at, true)}</span>
                </span>
                {!n.read_at ? <span className="pro-badge pro-badge-brass">Nouveau</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <Empty title="Aucune notification">Validation de compte, devis, commandes : tout ce qui bouge apparaît ici.</Empty>
      )}
    </>
  );
}
