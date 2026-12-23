import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { Kpi } from "@/components/glam/admin-ui";
import { PageHead } from "@/components/glam/pro-ui";
import { QueueList } from "@/components/glam/prospection-ui";
import { prospectionQueueFn } from "@/lib/admin/prospection.functions";

export const Route = createFileRoute("/pro/_espace/admin/prospection/")({
  validateSearch: z.object({ pour: z.coerce.number().int().positive().optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => prospectionQueueFn({ data: { owner: deps.pour } }),
  head: () => ({ meta: [{ title: "Mes appels du jour · Prospection | GLAM lighting" }] }),
  component: Queue,
});

function Queue() {
  const d = Route.useLoaderData();
  const first = d.due[0] ?? d.fresh[0];
  const todo = d.due.length + d.fresh.length;
  const who = d.owner === d.me.id ? null : d.team.find((t) => t.id === d.owner)?.name;
  return (
    <>
      <PageHead
        kicker="Prospection"
        lead="Votre liste du jour : les rappels promis d'abord, puis les nouveaux prospects. Ouvrez la fiche, appelez, cliquez le résultat : la suite se prépare toute seule."
        title={who ? `Appels du jour de ${who}` : "Mes appels du jour"}
      >
        {first ? (
          <Link className="pro-btn" params={{ id: String(first.contact_id) }} to="/pro/admin/prospection/$id">
            Commencer : prochain appel
          </Link>
        ) : null}
      </PageHead>

      {d.manager && d.team.length > 1 ? (
        <form className="pro-panel" method="get" style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "end" }}>
          <label className="pro-field">
            <span className="pro-label">Voir la liste de</span>
            <select defaultValue={String(d.owner)} name="pour">
              {d.team.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <button className="pro-btn-line" type="submit">
            Afficher
          </button>
          <Link className="pro-btn-line" to="/pro/admin/prospection/equipe">
            Suivi de l'équipe et import
          </Link>
          <Link className="pro-btn-line" to="/pro/admin/prospection/recovery">
            Anciens clients à relancer
          </Link>
        </form>
      ) : null}

      <div className="ax-kpis" style={{ marginTop: "1.5rem" }}>
        <Kpi label="À appeler aujourd'hui" tone={todo ? "alert" : undefined} value={todo} />
        <Kpi label="Appels passés aujourd'hui" value={d.calls.today} />
        <Kpi label="Intéressés ou RDV aujourd'hui" tone={d.calls.ok ? "ok" : undefined} value={d.calls.ok} />
        <Kpi label="Prospects en cours" value={d.open} />
      </div>

      <section className="pro-panel">
        <h2 className="pro-h2">Rappels et relances du jour ({d.due.length})</h2>
        <QueueList empty="Aucun rappel ni relance prévus aujourd'hui." items={d.due} today={d.today} />
      </section>
      <section className="pro-panel">
        <h2 className="pro-h2">Nouveaux prospects à appeler ({d.fresh.length})</h2>
        <QueueList
          empty={d.open ? "Plus de nouveau prospect pour aujourd'hui." : "Votre liste est vide. L'administrateur peut vous attribuer des prospects dans « Suivi de l'équipe et import »."}
          items={d.fresh}
          today={d.today}
        />
      </section>
      <section className="pro-panel">
        <h2 className="pro-h2">Rendez-vous à venir ({d.rdv.length})</h2>
        <QueueList empty="Aucun rendez-vous prévu." items={d.rdv} today={d.today} />
      </section>
    </>
  );
}
