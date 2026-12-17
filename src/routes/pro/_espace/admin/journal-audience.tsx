import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { Empty, fmtDate, PageHead, Stat, useAction } from "@/components/glam/pro-ui";
import { JournalTabs } from "@/components/journal/journal-editor";
import { adminJournalStatsFn, adminUnsubscribeFn } from "@/lib/journal/journal-admin.functions";

export const Route = createFileRoute("/pro/_espace/admin/journal-audience")({
  validateSearch: z.object({ days: z.coerce.number().int().min(7).max(365).optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ days: search.days ?? 30 }),
  loader: ({ deps }) => adminJournalStatsFn({ data: { days: deps.days } }),
  head: () => ({ meta: [{ title: "Audience · Journal | GLAM lighting" }] }),
  component: Audience,
});

function Audience() {
  const { daily, perArticle, subscribers, topProducts } = Route.useLoaderData();
  const { days } = Route.useLoaderDeps();
  const { act } = useAction();
  const totals = perArticle.reduce(
    (t, a) => ({ clicks: t.clicks + a.clicks, inquiries: t.inquiries + a.inquiries, shares: t.shares + a.shares, views: t.views + a.views }),
    { clicks: 0, inquiries: 0, shares: 0, views: 0 },
  );
  const max = Math.max(1, ...daily.map((d) => d.views + d.actions));

  function exportCsv() {
    const rows = [["email", "source", "date"], ...subscribers.list.map((s) => [s.email, s.source ?? "", s.created_at])];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    a.download = `newsletter-glam-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  return (
    <>
      <PageHead kicker="Journal" lead="Lectures, clics vers le catalogue, partages et demandes générées par les articles." title="Audience et newsletter">
        <div className="pro-chips">
          {[7, 30, 90, 365].map((d) => (
            <a aria-current={days === d ? "page" : undefined} href={`/pro/admin/journal-audience?days=${d}`} key={d}>
              {d === 365 ? "12 mois" : `${d} jours`}
            </a>
          ))}
        </div>
      </PageHead>
      <JournalTabs current="audience" />
      <div className="pro-stats">
        <Stat label="Lectures" value={totals.views} />
        <Stat label="Clics vers les fiches produits" note={totals.views ? `${Math.round((totals.clicks / totals.views) * 100)} % des lectures` : undefined} value={totals.clicks} />
        <Stat label="Demandes de conseil et rendez-vous" value={totals.inquiries} />
        <Stat label="Partages" value={totals.shares} />
        <Stat label="Abonnés à la newsletter" note={subscribers.recent ? `+${subscribers.recent} sur la période` : undefined} value={subscribers.total} />
      </div>

      <section className="pro-panel">
        <h2 className="pro-h2">Activité quotidienne</h2>
        {daily.length ? (
          <>
            <div aria-label="Lectures et actions par jour" className="jx-bars" role="img">
              {daily.map((d) => (
                <span key={d.day} style={{ height: `${((d.views + d.actions) / max) * 100}%` }} title={`${fmtDate(d.day)} : ${d.views} lectures, ${d.actions} actions`}>
                  <i style={{ height: `${d.views + d.actions ? (d.actions / (d.views + d.actions)) * 100 : 0}%` }} />
                </span>
              ))}
            </div>
            <div className="jx-legend">
              <span>
                <b className="jx-legend-views" style={{ background: "var(--g-laiton)" }} />
                Lectures
              </span>
              <span>
                <b style={{ background: "var(--g-nuit)" }} />
                Clics, partages et demandes
              </span>
            </div>
          </>
        ) : (
          <Empty title="Pas encore de données">Les statistiques apparaissent dès les premières visites des articles.</Empty>
        )}
      </section>

      <div className="pro-grid-2" style={{ marginTop: "1.5rem" }}>
        <section className="pro-panel pro-table-wrap" style={{ padding: 0 }}>
          <table className="pro-table">
            <thead>
              <tr>
                <th>Article</th>
                <th className="num">Lectures</th>
                <th className="num">Clics produits</th>
                <th className="num">Partages</th>
                <th className="num">Demandes</th>
              </tr>
            </thead>
            <tbody>
              {perArticle.map((a) => (
                <tr key={a.id}>
                  <td>
                    <a href={`/pro/admin/journal/${a.id}`}>{a.title}</a>
                    <span className="pro-hint" style={{ display: "block" }}>
                      {a.category_name}
                    </span>
                  </td>
                  <td className="num">{a.views}</td>
                  <td className="num">{a.clicks}</td>
                  <td className="num">{a.shares}</td>
                  <td className="num">{a.inquiries}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="pro-panel">
          <h2 className="pro-h2">Produits les plus consultés depuis le journal</h2>
          {topProducts.length ? (
            <ul className="pro-list">
              {topProducts.map((p) => (
                <li key={p.id}>
                  <span className="pro-list-main">
                    <a href={`/produit/${p.slug}`} rel="noreferrer" target="_blank">
                      {p.name}
                    </a>
                    <span className="pro-list-meta">{p.brand}</span>
                  </span>
                  <strong>{p.clicks}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Aucun clic pour l'instant" />
          )}
        </section>
      </div>

      <section className="pro-panel" style={{ marginTop: "1.5rem" }}>
        <div className="pro-panel-head">
          <h2 className="pro-h2">Abonnés à la newsletter ({subscribers.total})</h2>
          {subscribers.list.length ? (
            <button className="pro-btn-line" onClick={exportCsv} type="button">
              Exporter en CSV
            </button>
          ) : null}
        </div>
        {subscribers.list.length ? (
          <ul className="pro-list">
            {subscribers.list.slice(0, 200).map((s) => (
              <li key={s.id}>
                <span className="pro-list-main">
                  {s.email}
                  <span className="pro-list-meta">
                    {fmtDate(s.created_at)}
                    {s.source ? ` · ${s.source}` : ""}
                  </span>
                </span>
                <button className="pro-link pro-link-danger" onClick={() => window.confirm(`Désinscrire ${s.email} ?`) && act(() => adminUnsubscribeFn({ data: { id: s.id } }))} type="button">
                  Désinscrire
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="Aucun abonné pour l'instant">Le formulaire d'inscription figure sur toutes les pages du journal.</Empty>
        )}
      </section>
    </>
  );
}
