import { createFileRoute, Link } from "@tanstack/react-router";

import { Badge, fmtDate, fmtMoney, fmtSize, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { getQuoteFn, QUOTE_STATUS, respondQuoteFn } from "@/lib/pro/pro.functions";

export const Route = createFileRoute("/pro/_espace/devis/$id")({
  loader: ({ params }) => getQuoteFn({ data: { id: Number(params.id) } }),
  head: ({ loaderData }) => ({ meta: [{ title: `Devis ${loaderData?.quote.number ?? ""} · Espace pro | GLAM lighting` }] }),
  component: Quote,
});

const STEPS = ["envoyee", "en_etude", "devis_envoye", "accepte"];
const STEP_LABEL = ["Demande envoyée", "En étude", "Devis reçu", "Accepté"];

function Quote() {
  const { quote: q, lines, order, files } = Route.useLoaderData();
  const { act, busy, error } = useAction();
  const priced = ["devis_envoye", "accepte", "refuse"].includes(q.status);
  const at = STEPS.indexOf(q.status);
  const lineTotal = (l: (typeof lines)[number]) => (l.unit_price == null ? null : l.unit_price * (1 - (l.discount_pct ?? 0) / 100) * l.qty);

  return (
    <>
      <PageHead kicker={q.kind === "prix" ? "Demande de prix" : "Devis"} lead={`Créé le ${fmtDate(String(q.created_at))}${q.project ? ` · Projet ${q.project}` : ""}`} title={q.number}>
        <Badge label={QUOTE_STATUS[q.status] ?? q.status} status={q.status} />
        {priced ? (
          <button className="pro-btn-ghost" onClick={() => window.print()} type="button">
            Imprimer
          </button>
        ) : null}
      </PageHead>
      {at >= 0 ? (
        <ol className="pro-steps">
          {STEP_LABEL.map((s, i) => (
            <li data-done={i <= at} key={s}>
              {s}
            </li>
          ))}
        </ol>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {order ? (
        <Notice tone="ok">
          Commande{" "}
          <Link className="pro-link" params={{ id: String(order.id) }} to="/pro/commandes/$id">
            {order.number}
          </Link>{" "}
          confirmée.
        </Notice>
      ) : null}
      {q.status === "devis_envoye" ? (
        <div className="pro-panel" style={{ marginBottom: "1.5rem" }}>
          <h2 className="pro-h2">Votre devis est prêt</h2>
          {q.admin_message ? <p style={{ whiteSpace: "pre-line", lineHeight: 1.6 }}>{String(q.admin_message)}</p> : null}
          <p className="pro-muted">
            {q.valid_until ? `Valable jusqu'au ${fmtDate(String(q.valid_until))}. ` : ""}
            {q.delivery_estimate ? `Délai estimatif : ${q.delivery_estimate}.` : ""}
          </p>
          <div className="pro-head-actions">
            <button className="pro-btn" disabled={busy} onClick={() => act(() => respondQuoteFn({ data: { decision: "accepte", id: q.id } }))} type="button">
              Accepter le devis
            </button>
            <button
              className="pro-btn-ghost"
              disabled={busy}
              onClick={() => {
                const message = window.prompt("Une remarque pour votre conseiller ? (facultatif)") ?? undefined;
                void act(() => respondQuoteFn({ data: { decision: "refuse", id: q.id, message } }));
              }}
              type="button"
            >
              Refuser
            </button>
          </div>
        </div>
      ) : null}

      <div className="pro-table-wrap">
        <table className="pro-table">
          <thead>
            <tr>
              <th>Article</th>
              <th>Espace</th>
              <th className="num">Qté</th>
              {priced ? <th className="num">Prix unitaire HT</th> : null}
              {priced ? <th className="num">Remise</th> : null}
              {priced ? <th className="num">Total HT</th> : null}
              <th>Disponibilité</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <span className="pro-rowlink">
                    <span className="pro-thumb">{l.img ? <img alt="" src={l.img.s} /> : null}</span>
                    <span>
                      {l.slug ? <a href={`/pro/catalogue/${l.slug}`}>{l.label}</a> : l.label}
                      <span className="pro-list-meta">
                        {[l.ref ? `réf. ${l.ref}` : null, l.variant, l.comment].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </span>
                </td>
                <td>{l.space ?? "—"}</td>
                <td className="num">{l.qty}</td>
                {priced ? <td className="num">{l.unit_price != null ? fmtMoney(l.unit_price) : "—"}</td> : null}
                {priced ? <td className="num">{l.discount_pct ? `${String(l.discount_pct).replace(".", ",")} %` : "—"}</td> : null}
                {priced ? <td className="num">{lineTotal(l) != null ? fmtMoney(lineTotal(l)) : "—"}</td> : null}
                <td>{l.availability ?? (priced ? "—" : "À confirmer")}</td>
              </tr>
            ))}
          </tbody>
          {priced && q.total_ht != null ? (
            <tfoot>
              <tr>
                <td colSpan={5} style={{ textAlign: "right" }}>
                  <strong style={{ fontWeight: 500 }}>Total HT</strong>
                </td>
                <td className="num">
                  <strong style={{ fontWeight: 500 }}>{fmtMoney(Number(q.total_ht))}</strong>
                </td>
                <td />
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>

      <div className="pro-grid-2 pro-section">
        <section className="pro-panel">
          <h2 className="pro-h2">Votre message</h2>
          <p style={{ margin: 0, whiteSpace: "pre-line" }}>{q.message ? String(q.message) : "—"}</p>
        </section>
        <section className="pro-panel">
          <h2 className="pro-h2">Documents</h2>
          {files.length ? (
            <ul className="pro-list">
              {files.map((f) => (
                <li key={f.id}>
                  <a href={`/pro/api/fichier/${f.id}`} rel="noreferrer" target="_blank">
                    {f.filename}
                  </a>
                  <span className="pro-list-meta">{fmtSize(f.size)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pro-muted" style={{ margin: 0 }}>Le devis signé et les documents joints par votre conseiller apparaîtront ici.</p>
          )}
          {["envoyee", "en_etude"].includes(q.status) ? (
            <button
              className="pro-link pro-link-danger"
              onClick={() => {
                if (window.confirm("Annuler cette demande ?")) void act(() => respondQuoteFn({ data: { decision: "annule", id: q.id } }));
              }}
              style={{ marginTop: "1rem" }}
              type="button"
            >
              Annuler la demande
            </button>
          ) : null}
        </section>
      </div>
    </>
  );
}
