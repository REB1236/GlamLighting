import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { Bars, Columns, Delta, Kpi, mad, pct } from "@/components/glam/admin-ui";
import { fmtDate, PageHead } from "@/components/glam/pro-ui";
import { PAYMENTS } from "@/lib/admin/options";
import { pilotageFn } from "@/lib/admin/pilotage.functions";

export const Route = createFileRoute("/pro/_espace/admin/pilotage")({
  validateSearch: z.object({
    annee: z.number().int().min(2000).max(2100).optional().catch(undefined),
    showroom: z.string().max(80).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => pilotageFn({ data: { showroom: deps.showroom || undefined, year: deps.annee } }),
  head: () => ({ meta: [{ title: "Pilotage · Finance | GLAM lighting" }] }),
  component: Pilotage,
});

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function href(year: number, showroom: string | null) {
  const p = new URLSearchParams({ annee: String(year) });
  if (showroom) p.set("showroom", showroom);
  return `/pro/admin/pilotage?${p}`;
}

function Pilotage() {
  const d = Route.useLoaderData();
  const cur = d.perYear.find((r) => r.y === d.year);
  const prev = d.perYear.find((r) => r.y === d.year - 1);
  const byMonth = new Map(d.months.map((m) => [m.m, m.ttc]));
  const months = MONTHS.map((label, i) => {
    const mm = String(i + 1).padStart(2, "0");
    return { label, sub: byMonth.get(`${d.year - 1}-${mm}`) ?? 0, value: byMonth.get(`${d.year}-${mm}`) ?? 0 };
  });
  const due = d.unpaidByYear.reduce((a, r) => a + r.v, 0);
  const openTotal = d.open.reduce((a, r) => a + r.total_ttc, 0);
  const partial = d.cut !== "12-31";

  return (
    <>
      <PageHead
        kicker="Finance & reporting"
        lead={`Toutes les ventes, historique de l'ancien logiciel compris. Montants TTC en MAD, marge en HT (TVA ${d.vat} %).${partial ? ` ${d.year} : jusqu'au ${fmtDate(d.last)}, comparé à la même période de ${d.year - 1}.` : ""}`}
        title="Pilotage"
      >
        <Link className="pro-btn-line" to="/pro/admin/reprise">
          Mettre à jour les données
        </Link>
      </PageHead>

      {!d.years.length ? (
        <section className="pro-panel">
          <p className="pro-muted">Aucune vente enregistrée pour l'instant.</p>
          <Link className="pro-btn" to="/pro/admin/reprise">
            Importer l'historique
          </Link>
        </section>
      ) : (
        <>
          <div className="pro-chips" style={{ marginBottom: "0.75rem" }}>
            {d.years.map((y) => (
              <a aria-pressed={y === d.year} href={href(y, d.showroom)} key={y}>
                {y}
              </a>
            ))}
          </div>
          <div className="pro-chips" style={{ marginBottom: "1rem" }}>
            <a aria-pressed={!d.showroom} href={href(d.year, null)}>
              Tous les showrooms
            </a>
            {d.showroomList.map((s) => (
              <a aria-pressed={d.showroom === s} href={href(d.year, s)} key={s}>
                {s}
              </a>
            ))}
          </div>

          <div className="ax-kpis">
            <Kpi delta={<Delta before={d.ytdPrev.ttc} now={cur?.ttc ?? 0} />} label={`Chiffre d'affaires ${d.year}`} note={`${mad(d.ytdPrev.ttc)} sur la même période ${d.year - 1}`} value={mad(cur?.ttc ?? 0)} />
            <Kpi delta={<Delta before={d.ytdPrev.n} now={cur?.n ?? 0} />} label="Ventes" note={`${d.ytdPrev.n} sur la même période ${d.year - 1}`} value={String(cur?.n ?? 0)} />
            <Kpi delta={prev ? <Delta before={prev.avg} now={cur?.avg ?? 0} /> : undefined} label="Panier moyen" value={mad(cur?.avg ?? 0)} />
            <Kpi label="Marge brute HT" note={cur?.rate != null ? `taux ${pct(cur.rate)}` : "prix d'achat manquants"} value={cur?.margin != null ? mad(cur.margin) : "—"} />
            <Kpi label="Clients acheteurs" note={`${d.clients.new} nouveau(x), ${d.clients.back} fidèle(s)`} value={String(d.clients.active)} />
            <Kpi label="À encaisser · 12 derniers mois" note={`${d.dueRecent.n} vente(s) · ${mad(due - d.dueRecent.v)} plus anciens, à vérifier`} tone={d.dueRecent.v ? "alert" : undefined} value={mad(d.dueRecent.v)} />
            <Kpi label="Réservations et commandes en cours" note={`${d.open.length}${d.open.length === 40 ? "+" : ""} dossier(s)`} value={mad(openTotal)} />
          </div>

          <section className="pro-panel">
            <div className="pro-panel-head">
              <h2 className="pro-h2">Mois par mois</h2>
              <span className="pro-small pro-muted">
                <span className="ax-legend ax-legend-a" /> {d.year} <span className="ax-legend ax-legend-b" /> {d.year - 1}
              </span>
            </div>
            <Columns data={months} height={180} />
          </section>

          <section className="pro-panel">
            <h2 className="pro-h2">Année par année</h2>
            <div className="pro-table-wrap" style={{ border: 0 }}>
              <table className="pro-table">
                <thead>
                  <tr>
                    <th>Année</th>
                    <th className="num">CA TTC</th>
                    <th className="num">Ventes</th>
                    <th className="num">Panier moyen</th>
                    <th className="num">Marge HT</th>
                    <th className="num">Taux</th>
                  </tr>
                </thead>
                <tbody>
                  {[...d.perYear].reverse().map((r) => (
                    <tr key={r.y}>
                      <td>
                        <a className="pro-link" href={href(r.y, d.showroom)}>
                          {r.y}
                        </a>
                      </td>
                      <td className="num">{mad(r.ttc)}</td>
                      <td className="num">{r.n}</td>
                      <td className="num">{mad(r.avg)}</td>
                      <td className="num">{r.margin != null ? mad(r.margin) : "—"}</td>
                      <td className="num">{pct(r.rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="pro-grid-2">
            {!d.showroom ? (
              <section className="pro-panel">
                <h2 className="pro-h2">Par showroom · {d.year}</h2>
                <Bars data={d.showrooms.map((s) => ({ href: s.showroom ? href(d.year, s.showroom) : undefined, label: s.showroom ?? "Saisies du back-office", note: `${s.n} vente(s)`, value: s.ttc }))} />
              </section>
            ) : null}
            <section className="pro-panel">
              <h2 className="pro-h2">Par commercial(e) · {d.year}</h2>
              <Bars data={d.sellers.map((s) => ({ label: s.name ?? "Non attribué", note: `${s.n} vente(s)${s.rate != null ? ` · marge ${pct(s.rate)}` : ""}`, value: s.ttc }))} />
            </section>
            <section className="pro-panel">
              <h2 className="pro-h2">Par marque · {d.year}</h2>
              <Bars data={d.brands.map((b) => ({ label: b.brand ?? "", note: `${b.qty} pièce(s)${b.rate != null ? ` · marge ${pct(b.rate)}` : ""}`, value: b.ttc }))} />
            </section>
            <section className="pro-panel">
              <h2 className="pro-h2">Meilleurs produits · {d.year}</h2>
              <Bars data={d.products.map((p) => ({ label: p.label, note: `${p.qty} vendu(s)`, value: p.ttc }))} />
            </section>
            <section className="pro-panel">
              <h2 className="pro-h2">Moyens de paiement · {d.year}</h2>
              <Bars data={d.payments.map((p) => ({ label: p.payment ? (PAYMENTS[p.payment as keyof typeof PAYMENTS] ?? p.payment) : "Non précisé", note: `${p.n} vente(s)`, value: p.ttc }))} />
            </section>
          </div>

          <section className="pro-panel">
            <div className="pro-panel-head">
              <h2 className="pro-h2">À encaisser</h2>
              <Link className="pro-link" search={{ status: "a_payer" }} to="/pro/admin/ventes">
                Toutes les ventes à encaisser
              </Link>
            </div>
            <p className="pro-small pro-muted">
              Reste dû après les paiements et les avoirs enregistrés dans l'ancien logiciel (import des paiements). Les ventes sorties du suivi (Vilux, Eglo Africa, magasins fermés) ne sont pas comptées.
            </p>
            <div className="pro-grid-2">
              <div>
                <h3 className="pro-h3">Par année</h3>
                <Bars data={d.unpaidByYear.map((r) => ({ label: r.y, note: `${r.n} vente(s)`, value: r.v }))} />
              </div>
              <div>
                <h3 className="pro-h3">Par showroom</h3>
                <Bars data={d.unpaidByShowroom.map((r) => ({ label: r.showroom ?? "Saisies du back-office", note: `${r.n} vente(s) · dernière ${fmtDate(r.last)}`, value: r.v }))} />
              </div>
            </div>
            <SalesTable rows={d.unpaid} />
          </section>

          {d.writtenOff.length ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Sorties du suivi des encaissements</h2>
              <p className="pro-small pro-muted">
                Commandes offertes, annulées après facturation ou jugées irrécouvrables, selon les justificatifs du gérant. Elles ne sont plus comptées dans « À encaisser » mais restent dans le chiffre d'affaires tant qu'aucun avoir n'est saisi.
              </p>
              <SalesTable rows={d.writtenOff} />
            </section>
          ) : null}

          {d.transfers.length ? (
            <section className="pro-panel">
              <h2 className="pro-h2">Opérations internes au groupe</h2>
              <p className="pro-small pro-muted">Transferts de stock entre magasins et apports de la holding, enregistrés comme des ventes dans l'ancien logiciel. Ils ne comptent ni dans le chiffre d'affaires ni dans les montants à encaisser.</p>
              <Bars data={d.transfers.map((r) => ({ label: r.y, note: `${r.n} opération(s)`, value: r.v }))} />
            </section>
          ) : null}

          <section className="pro-panel">
            <h2 className="pro-h2">Réservations et commandes en cours</h2>
            <SalesTable rows={d.open} />
          </section>

          <p className="pro-small pro-muted">
            La marge porte sur les lignes dont le prix d'achat est connu, après remises. Elle ne remplace pas la comptabilité de votre expert-comptable.
          </p>
        </>
      )}
    </>
  );
}

function SalesTable({ rows }: { rows: { id: number; number: string; sold_at: string; customer: string | null; total_ttc: number; showroom: string | null; seller: string | null; erp_status: string | null; collect_note?: string | null }[] }) {
  if (!rows.length) return <p className="pro-muted">Rien en attente.</p>;
  return (
    <div className="pro-table-wrap" style={{ border: 0, marginTop: "1rem" }}>
      <table className="pro-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>N°</th>
            <th>Client</th>
            <th>Showroom</th>
            <th>Commercial(e)</th>
            <th>Statut d'origine</th>
            <th>Suivi</th>
            <th className="num">Reste dû TTC</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{fmtDate(r.sold_at)}</td>
              <td>
                <Link className="pro-link" params={{ id: String(r.id) }} to="/pro/admin/ventes/$id">
                  {r.number}
                </Link>
              </td>
              <td>{r.customer || "—"}</td>
              <td>{r.showroom ?? "—"}</td>
              <td>{r.seller ?? "—"}</td>
              <td className="pro-small">{r.erp_status ?? "—"}</td>
              <td className="pro-small">{r.collect_note ?? "—"}</td>
              <td className="num">{mad(r.total_ttc)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
