import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { Bars, Columns, Delta, ExportButton, Kpi, mad, pct } from "@/components/glam/admin-ui";
import { fmtDate, PageHead } from "@/components/glam/pro-ui";
import { financeFn } from "@/lib/admin/finance.functions";
import { exportFn } from "@/lib/admin/import.functions";
import { EXPENSE_CATEGORIES, PAYMENTS, SALE_CHANNELS } from "@/lib/admin/options";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const Route = createFileRoute("/pro/_espace/admin/finance")({
  validateSearch: z.object({ from: day.optional().catch(undefined), to: day.optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => financeFn({ data: deps }),
  head: () => ({ meta: [{ title: "Finance & reporting | GLAM lighting" }] }),
  component: Finance,
});

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

function presets() {
  const n = new Date();
  const y = n.getUTCFullYear();
  const m = n.getUTCMonth();
  const q = Math.floor(m / 3) * 3;
  return [
    ["Ce mois", iso(new Date(Date.UTC(y, m, 1))), iso(new Date(Date.UTC(y, m + 1, 0)))],
    ["Mois dernier", iso(new Date(Date.UTC(y, m - 1, 1))), iso(new Date(Date.UTC(y, m, 0)))],
    ["Ce trimestre", iso(new Date(Date.UTC(y, q, 1))), iso(new Date(Date.UTC(y, q + 3, 0)))],
    ["Cette année", `${y}-01-01`, `${y}-12-31`],
    ["12 derniers mois", iso(new Date(Date.UTC(y, m - 11, 1))), iso(new Date(Date.UTC(y, m + 1, 0)))],
  ] as const;
}

function Finance() {
  const d = Route.useLoaderData();
  const c = d.cur;
  const b = d.before;
  return (
    <>
      <PageHead kicker="Finance & reporting" lead={`Du ${fmtDate(d.from)} au ${fmtDate(d.to)}, comparé au ${fmtDate(d.prev.from)} – ${fmtDate(d.prev.to)}. Montants en MAD, TVA ${d.vat} %.`} title="Rentabilité">
        <ExportButton filename="glam-ventes-detail.xlsx" label="Ventes en Excel" load={() => exportFn({ data: { type: "ventes" } })} />
        <ExportButton filename="glam-depenses.xlsx" label="Dépenses en Excel" load={() => exportFn({ data: { type: "depenses" } })} />
      </PageHead>
      <div className="pro-chips" style={{ marginBottom: "0.75rem" }}>
        {presets().map(([label, from, to]) => (
          <a aria-pressed={d.from === from && d.to === to} href={`/pro/admin/finance?from=${from}&to=${to}`} key={label}>
            {label}
          </a>
        ))}
      </div>
      <form action="/pro/admin/finance" className="ax-filters" method="get">
        <label className="ax-inline">
          Du <input defaultValue={d.from} name="from" type="date" />
        </label>
        <label className="ax-inline">
          au <input defaultValue={d.to} name="to" type="date" />
        </label>
        <button className="pro-btn-line" type="submit">
          Afficher
        </button>
      </form>

      <div className="ax-kpis">
        <Kpi delta={<Delta before={b.ttc} now={c.ttc} />} label="Chiffre d'affaires showroom TTC" note={`${c.count} vente(s) · voir le détail`} to={`/pro/admin/ventes?from=${d.from}&to=${d.to}`} value={mad(c.ttc)} />
        <Kpi label="Chiffre d'affaires HT" value={mad(c.ht)} />
        <Kpi delta={<Delta before={b.margin} now={c.margin} />} label="Marge brute HT" note={c.missingCost ? `${c.missingCost} ligne(s) sans prix d'achat, exclues` : pct(c.marginRate)} value={mad(c.margin)} />
        <Kpi delta={<Delta before={b.expenses} invert now={c.expenses} />} label="Dépenses" to="/pro/admin/depenses" value={mad(c.expenses)} />
        <Kpi label="Résultat estimé" note="marge brute − dépenses" tone={c.result < 0 ? "alert" : "ok"} value={mad(c.result)} />
        <Kpi label="Panier moyen TTC" value={mad(c.avg)} />
        <Kpi label="Commandes pros (HT)" note={`${d.pro.count} commande(s)`} to="/pro/admin/commandes" value={mad(d.pro.ht)} />
        <Kpi label="Achats fournisseurs" note="commandés sur la période" to="/pro/admin/achats" value={mad(d.purchases)} />
        <Kpi label="Reste à encaisser" note={`${d.due.count} vente(s)`} to="/pro/admin/pilotage" tone={d.due.value ? "alert" : undefined} value={mad(d.due.value)} />
        <Kpi label="Valeur du stock" note={d.stock.missingCost ? `${d.stock.missingCost} article(s) sans prix` : "au prix d'achat"} to="/pro/admin/stocks" value={mad(d.stock.value)} />
      </div>

      <section className="pro-panel">
        <div className="pro-panel-head">
          <h2 className="pro-h2">12 derniers mois</h2>
          <span className="pro-small pro-muted">
            <span className="ax-legend ax-legend-a" /> ventes TTC <span className="ax-legend ax-legend-b" /> dépenses
          </span>
        </div>
        <Columns data={d.months.map((m) => ({ label: `${MONTHS[Number(m.month.slice(5)) - 1]}`, sub: m.exp ?? 0, value: m.ttc ?? 0 }))} height={180} />
        {d.months.length ? (
          <div className="pro-table-wrap" style={{ border: 0, marginTop: "1rem" }}>
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Mois</th>
                  <th className="num">Ventes TTC</th>
                  <th className="num">Marge HT</th>
                  <th className="num">Dépenses</th>
                </tr>
              </thead>
              <tbody>
                {d.months.map((m) => (
                  <tr key={m.month}>
                    <td>
                      {MONTHS[Number(m.month.slice(5)) - 1]} {m.month.slice(0, 4)}
                    </td>
                    <td className="num">{mad(m.ttc ?? 0)}</td>
                    <td className="num">{m.margin != null ? mad(m.margin) : "—"}</td>
                    <td className="num">{mad(m.exp ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <div className="pro-grid-2">
        <section className="pro-panel">
          <h2 className="pro-h2">Par marque</h2>
          <Bars
            data={d.byBrand.map((x) => ({
              label: x.brand ?? "",
              note: x.margin != null ? `marge ${mad(x.margin)}` : `${x.qty} pièce(s)`,
              value: x.ttc,
            }))}
          />
        </section>
        <section className="pro-panel">
          <h2 className="pro-h2">Meilleurs produits</h2>
          <Bars data={d.byProduct.map((x) => ({ label: x.label, note: `${x.qty} vendue(s)`, value: x.ttc }))} />
        </section>
        <section className="pro-panel">
          <h2 className="pro-h2">Dépenses par poste</h2>
          <Bars data={d.byCategory.map((x) => ({ label: EXPENSE_CATEGORIES[x.category as keyof typeof EXPENSE_CATEGORIES] ?? x.category, value: x.v }))} />
          <p style={{ marginTop: "1rem" }}>
            <Link className="pro-link" to="/pro/admin/depenses">
              Saisir une dépense
            </Link>
          </p>
        </section>
        <section className="pro-panel">
          <h2 className="pro-h2">Par vendeur</h2>
          <Bars data={d.bySeller.map((x) => ({ label: x.name ?? "Non attribué", note: `${x.n} vente(s)`, value: x.ttc }))} />
          <h3 className="pro-h3" style={{ marginTop: "1.5rem" }}>
            Par canal
          </h3>
          <Bars data={d.byChannel.map((x) => ({ label: SALE_CHANNELS[x.channel as keyof typeof SALE_CHANNELS] ?? x.channel, note: `${x.n}`, value: x.ttc }))} />
          <h3 className="pro-h3" style={{ marginTop: "1.5rem" }}>
            Par moyen de paiement
          </h3>
          <Bars data={d.byPayment.map((x) => ({ label: x.payment ? (PAYMENTS[x.payment as keyof typeof PAYMENTS] ?? x.payment) : "Non précisé", note: `${x.n}`, value: x.ttc }))} />
        </section>
      </div>
      <p className="pro-small pro-muted">
        La marge est calculée sur les lignes dont le prix d'achat est connu au moment de la vente. Le résultat estimé ne remplace pas la comptabilité de votre expert-comptable.
      </p>
    </>
  );
}
