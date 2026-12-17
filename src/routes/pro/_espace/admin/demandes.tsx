import { createFileRoute, Link } from "@tanstack/react-router";

import { Badge, Empty, fmtDate, formValues, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { adminServicesFn, replyServiceFn } from "@/lib/pro/admin.functions";
import { SERVICE_KINDS, SERVICE_STATUS } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/admin/demandes")({
  loader: () => adminServicesFn(),
  head: () => ({ meta: [{ title: "Demandes de service · Administration | GLAM lighting" }] }),
  component: Requests,
});

function Requests() {
  const list = Route.useLoaderData();
  const { act, busy, error } = useAction();
  return (
    <>
      <PageHead kicker="Administration" lead="Études, sélections, recommandations techniques, propositions budgétaires et rendez-vous." title="Demandes de service" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {list.length ? (
        list.map((r) => (
          <section className="pro-panel" id={`d${r.id}`} key={r.id}>
            <div className="pro-panel-head">
              <h2 className="pro-h2">{SERVICE_KINDS[r.kind as keyof typeof SERVICE_KINDS] ?? r.kind}</h2>
              <Badge label={SERVICE_STATUS[r.status] ?? r.status} status={r.status} />
            </div>
            <p className="pro-list-meta" style={{ marginTop: 0 }}>
              <Link params={{ id: String(r.company_id) }} to="/pro/admin/comptes/$id">
                {r.company}
              </Link>{" "}
              · {r.requester}
              {r.phone ? (
                <>
                  {" · "}
                  <a href={`tel:${r.phone.replace(/\s/g, "")}`}>{r.phone}</a>
                </>
              ) : null}{" "}
              · {fmtDate(r.created_at, true)}
              {r.project ? ` · projet ${r.project}` : ""}
              {r.preferred_date ? ` · souhaité : ${r.preferred_date.replace("T", " à ")}` : ""}
            </p>
            <p style={{ whiteSpace: "pre-line" }}>{r.message}</p>
            <form
              className="pro-form"
              onSubmit={(e) => {
                e.preventDefault();
                const v = formValues(e.currentTarget);
                void act(() => replyServiceFn({ data: { admin_reply: v.reply, id: r.id, status: (v.status ?? "en_cours") as "nouvelle" | "en_cours" | "traitee" } }));
              }}
            >
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Réponse au client</span>
                <textarea defaultValue={r.admin_reply ?? ""} name="reply" placeholder="Visible par le client dans son espace, avec une notification." />
              </label>
              <label className="pro-field">
                <span className="pro-label">État</span>
                <select defaultValue={r.status} name="status">
                  {Object.entries(SERVICE_STATUS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <div className="pro-form-actions" style={{ gridColumn: "auto", alignSelf: "end" }}>
                <button className="pro-btn" disabled={busy} type="submit">
                  Enregistrer
                </button>
              </div>
            </form>
          </section>
        ))
      ) : (
        <Empty title="Aucune demande">Les demandes envoyées depuis la page Services arrivent ici.</Empty>
      )}
    </>
  );
}
