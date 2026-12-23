import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { Kpi, mad } from "@/components/glam/admin-ui";
import { Badge, fmtDate, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { stageLabel } from "@/components/glam/prospection-ui";
import { activateStrategicFn, setDirectionFn, strategicListFn } from "@/lib/admin/direction.functions";

export const Route = createFileRoute("/pro/_espace/admin/prospection/strategiques")({
  loader: () => strategicListFn(),
  head: () => ({ meta: [{ title: "Clients stratégiques · Prospection | GLAM lighting" }] }),
  component: Strategic,
});

type Data = Awaited<ReturnType<typeof strategicListFn>>;

function Strategic() {
  const d = Route.useLoaderData();
  const [q, setQ] = useState("");
  const active = d.rows.filter((r) => !r.direction_only).length;
  const shown = d.rows.filter((r) => `${r.name} ${r.email ?? ""} ${r.phone ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <PageHead
        kicker="Prospection"
        lead="État, ambassades, institutions et clients sensibles. Ils n'apparaissent dans aucune liste d'appels tant que vous ne les activez pas. Une fois activés, ils ont leur propre script et vos consignes."
        title="Clients stratégiques"
      >
        <Link className="pro-btn-line" to="/pro/admin/prospection/recovery">
          Anciens clients à relancer
        </Link>
      </PageHead>
      <div className="ax-kpis">
        <Kpi label="Mis de côté" value={d.rows.length - active} />
        <Kpi label="Activés" tone={active ? "ok" : undefined} value={active} />
      </div>
      <section className="pro-panel">
        <label className="pro-field" style={{ marginBottom: "1rem" }}>
          <span className="pro-label">Recherche</span>
          <input onChange={(e) => setQ(e.target.value)} placeholder="Nom, e-mail, téléphone…" value={q} />
        </label>
        {shown.map((r) => (
          <Row key={`${r.id}-${r.direction_only}`} r={r} team={d.team} />
        ))}
        {!shown.length ? <p className="pro-muted">Aucun client.</p> : null}
        <p className="pro-hint">Pour en ajouter un : ouvrez sa fiche dans le CRM et cochez « Client stratégique ou sensible ».</p>
      </section>
    </>
  );
}

function Row({ r, team }: { r: Data["rows"][number]; team: Data["team"] }) {
  const { act, busy, error } = useAction();
  const [owner, setOwner] = useState(r.owner_id ? String(r.owner_id) : "");
  const [brief, setBrief] = useState(r.strategic_brief ?? "");
  const on = !r.direction_only;
  return (
    <div className="pro-panel" style={{ marginBottom: "0.75rem" }}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center", justifyContent: "space-between" }}>
        <span className="pro-list-main">
          <Link params={{ id: String(r.id) }} to="/pro/admin/crm/$id">
            {r.name}
          </Link>
          <span className="pro-list-meta">
            {r.n ? `${r.n} achat(s), ${mad(r.total)}, dernier le ${fmtDate(r.last_at)}` : "Aucun achat"}
            {r.phone ? ` · ${r.phone}` : ""}
            {r.email ? ` · ${r.email}` : ""}
          </span>
        </span>
        <Badge label={on ? `Activé${r.owner ? ` · ${r.owner}` : ""}${r.stage ? ` · ${stageLabel(r.stage)}` : ""}` : "Mis de côté"} status={on ? "ok" : "muted"} />
      </div>
      <details style={{ marginTop: "0.75rem" }}>
        <summary style={{ cursor: "pointer" }}>{on ? "Modifier ou remettre de côté" : "Activer"}</summary>
        <div className="pro-form" style={{ marginTop: "0.75rem" }}>
          <label className="pro-field">
            <span className="pro-label">Suivi par</span>
            <select onChange={(e) => setOwner(e.target.value)} value={owner}>
              <option value="">Choisir…</option>
              {team.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className="pro-field pro-field-wide">
            <span className="pro-label">Vos consignes, affichées au-dessus du script</span>
            <textarea
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Qui demander, de la part de qui, ce qu'il faut proposer, ce qu'il ne faut pas dire…"
              rows={3}
              value={brief}
            />
          </label>
          <div className="pro-form-actions">
            <button className="pro-btn" disabled={busy || !owner} onClick={() => void act(() => activateStrategicFn({ data: { brief, id: r.id, ownerId: Number(owner) } }))} type="button">
              {on ? "Enregistrer" : "Activer ce client"}
            </button>
            {on ? (
              <button className="pro-btn-line" disabled={busy} onClick={() => void act(() => setDirectionFn({ data: { ids: [r.id], on: true } }))} type="button">
                Remettre de côté
              </button>
            ) : null}
          </div>
        </div>
      </details>
    </div>
  );
}
