import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { money } from "@/components/glam/admin-ui";
import { Empty, fmtDate, PageHead } from "@/components/glam/pro-ui";
import { MOVE_KINDS } from "@/lib/admin/options";
import { movesFn } from "@/lib/admin/stock.functions";

export const Route = createFileRoute("/pro/_espace/admin/mouvements")({
  validateSearch: z.object({ kind: z.string().max(20).optional().catch(undefined), page: z.coerce.number().int().min(1).optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => movesFn({ data: { kind: deps.kind || undefined, page: deps.page } }),
  head: () => ({ meta: [{ title: "Mouvements de stock | GLAM lighting" }] }),
  component: Moves,
});

function Moves() {
  const d = Route.useLoaderData();
  const s = Route.useSearch();
  return (
    <>
      <PageHead kicker="Stocks & achats" lead="Chaque entrée et chaque sortie, avec qui l'a faite et pourquoi." title="Mouvements de stock" />
      <div className="pro-chips" style={{ marginBottom: "1rem" }}>
        <a aria-pressed={!s.kind} href="/pro/admin/mouvements">
          Tous
        </a>
        {Object.entries(MOVE_KINDS).map(([k, v]) => (
          <a aria-pressed={s.kind === k} href={`/pro/admin/mouvements?kind=${k}`} key={k}>
            {v}
          </a>
        ))}
      </div>
      {d.rows.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Article</th>
                <th>Opération</th>
                <th className="num">Mouvement</th>
                <th className="num">Stock après</th>
                <th>Par</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((m) => (
                <tr key={m.id}>
                  <td>{fmtDate(m.created_at, true)}</td>
                  <td>
                    <Link params={{ id: String(m.item_id) }} to="/pro/admin/stocks/$id">
                      {m.label}
                    </Link>
                    {m.ref ? <div className="pro-muted pro-small">{m.ref}</div> : null}
                  </td>
                  <td>
                    {MOVE_KINDS[m.kind as keyof typeof MOVE_KINDS] ?? m.kind}
                    {m.note ? <div className="pro-muted pro-small">{m.note}</div> : null}
                    {m.unit_cost != null ? <div className="pro-muted pro-small">coût {money(m.unit_cost)}</div> : null}
                  </td>
                  <td className={`num ${m.delta < 0 ? "ax-red" : "ax-green"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
                  <td className="num">{m.qty_after ?? ""}</td>
                  <td>{m.author ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Aucun mouvement" />
      )}
      <nav className="pro-pager">
        {d.page > 1 ? <a href={`/pro/admin/mouvements?page=${d.page - 1}${s.kind ? `&kind=${s.kind}` : ""}`}>← Plus récents</a> : <span />}
        <span />
        {d.more ? <a href={`/pro/admin/mouvements?page=${d.page + 1}${s.kind ? `&kind=${s.kind}` : ""}`}>Plus anciens →</a> : <span />}
      </nav>
    </>
  );
}
