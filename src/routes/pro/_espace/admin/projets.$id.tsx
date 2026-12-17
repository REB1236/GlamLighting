import { createFileRoute, Link } from "@tanstack/react-router";

import { fmtDate, fmtSize, PageHead } from "@/components/glam/pro-ui";
import { adminProjectFn } from "@/lib/pro/admin.functions";

export const Route = createFileRoute("/pro/_espace/admin/projets/$id")({
  loader: ({ params }) => adminProjectFn({ data: { id: Number(params.id) } }),
  head: () => ({ meta: [{ title: "Projet client · Administration | GLAM lighting" }] }),
  component: AdminProject,
});

function AdminProject() {
  const { project: p, items, files } = Route.useLoaderData();
  const s = (v: unknown) => (v == null ? "" : String(v));
  const spaces = [...new Set(items.map((i) => i.space))];
  return (
    <>
      <PageHead kicker={s(p.company)} lead={[p.client && `Client ${s(p.client)}`, p.location, p.kind, p.budget && `Budget ${s(p.budget)}`, p.target_date && `Échéance ${fmtDate(s(p.target_date))}`].filter(Boolean).join(" · ")} title={s(p.name)}>
        <Link className="pro-btn-ghost" params={{ id: String(p.company_id) }} to="/pro/admin/comptes/$id">
          Fiche client
        </Link>
      </PageHead>
      <div className="pro-grid-2">
        <section>
          {spaces.map((sp) => (
            <div className="pro-space" key={sp}>
              <div className="pro-space-head">
                <h3>{sp}</h3>
              </div>
              <ul className="pro-items">
                {items
                  .filter((i) => i.space === sp)
                  .map((i) => (
                    <li className="pro-item" key={i.id}>
                      <span className="pro-thumb">{i.img ? <img alt="" src={i.img} /> : null}</span>
                      <span className="pro-item-body">
                        <span className="pro-card-brand">{i.brand}</span>
                        <a href={`/pro/catalogue/${i.slug}`}>{i.name}</a>
                        <span className="pro-list-meta">{[i.ref && `réf. ${i.ref}`, i.variant, i.comment].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="pro-item-side">× {i.qty}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          {!items.length ? <p className="pro-muted">Projet vide.</p> : null}
        </section>
        <aside className="pro-panel">
          <h2 className="pro-h2">Fichiers</h2>
          {files.length ? (
            <ul className="pro-list">
              {files.map((f) => (
                <li key={f.id}>
                  <a href={`/pro/api/fichier/${f.id}`} rel="noreferrer" target="_blank">
                    {f.filename}
                  </a>
                  <span className="pro-list-meta">
                    {f.kind === "plan" ? "Plan" : "Inspiration"} · {fmtSize(f.size)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pro-muted" style={{ margin: 0 }}>Aucun fichier.</p>
          )}
          {p.notes ? (
            <>
              <h3 className="pro-h3" style={{ marginTop: "1.5rem" }}>
                Notes du client
              </h3>
              <p style={{ whiteSpace: "pre-line" }}>{s(p.notes)}</p>
            </>
          ) : null}
        </aside>
      </div>
    </>
  );
}
