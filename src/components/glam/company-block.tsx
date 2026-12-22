import { Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { mad } from "@/components/glam/admin-ui";
import { fmtDate, Notice, useAction } from "@/components/glam/pro-ui";
import { type LinkedRecord, linkCompanyFn, searchCompaniesFn, unlinkCompanyFn } from "@/lib/admin/company-link.functions";

type Links = {
  company: LinkedRecord | null;
  companySales: { id: number; number: string; sold_at: string; total_ttc: number; status: string; customer_name: string | null }[];
  people: LinkedRecord[];
};

function Figures({ r }: { r: LinkedRecord }) {
  return (
    <span className="pro-list-meta">
      {r.sales_n ? `${r.sales_n} achat(s), ${mad(r.sales_total)}, dernier le ${fmtDate(r.last_sale)}` : "Aucun achat"}
      {r.phone ? ` · ${r.phone}` : ""}
      {r.email ? ` · ${r.email}` : ""}
      {r.has_ice ? " · ICE renseigné" : ""}
    </span>
  );
}

/** On a person's record: the company they buy through. On a company's record: the people attached to it. */
export function CompanyBlock({ contactId, edit, links, ownTotal }: { contactId: number; edit: boolean; links: Links; ownTotal: number }) {
  const router = useRouter();
  const { act, busy, error } = useAction();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<LinkedRecord[] | null>(null);
  const c = links.company;
  const linkedTotal = (c?.sales_total ?? 0) + links.people.reduce((s, p) => s + (p.sales_total ?? 0), 0);

  async function search() {
    if (q.trim().length < 2) return;
    const r = await act(() => searchCompaniesFn({ data: { exclude: contactId, q } }), { refresh: false });
    if (r) setFound(r);
  }

  return (
    <section className="pro-panel">
      <h2 className="pro-h2">{links.people.length && !c ? "Personnes de la société" : "Société"}</h2>
      {error ? <Notice tone="error">{error}</Notice> : null}

      {c ? (
        <>
          <ul className="pro-list">
            <li>
              <span className="pro-list-main">
                <Link params={{ id: String(c.id) }} to="/pro/admin/crm/$id">
                  {c.name}
                </Link>
                <Figures r={c} />
              </span>
              {edit ? (
                <button
                  className="pro-btn-line"
                  disabled={busy}
                  onClick={() => void act(() => unlinkCompanyFn({ data: { personId: contactId } })).then(() => router.invalidate())}
                  type="button"
                >
                  Détacher
                </button>
              ) : null}
            </li>
          </ul>
          {links.companySales.length ? (
            <details style={{ marginTop: "0.75rem" }}>
              <summary className="pro-hint" style={{ cursor: "pointer" }}>
                Achats facturés au nom de la société ({links.companySales.length})
              </summary>
              <ul className="pro-list">
                {links.companySales.map((s) => (
                  <li key={s.id}>
                    <span className="pro-list-main">
                      <Link params={{ id: String(s.id) }} to="/pro/admin/ventes/$id">
                        {s.number}
                      </Link>
                      <span className="pro-list-meta">
                        {fmtDate(s.sold_at)}
                        {s.customer_name ? ` · facturé à ${s.customer_name}` : ""}
                      </span>
                    </span>
                    <span className="pro-list-meta">{mad(s.total_ttc)}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      ) : null}

      {links.people.length ? (
        <ul className="pro-list">
          {links.people.map((p) => (
            <li key={p.id}>
              <span className="pro-list-main">
                <Link params={{ id: String(p.id) }} to="/pro/admin/crm/$id">
                  {p.name}
                </Link>
                <Figures r={p} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {c || links.people.length ? (
        <p style={{ marginTop: "0.75rem" }}>
          <strong>Valeur totale du client : {mad(ownTotal + linkedTotal)} TTC</strong>
          <span className="pro-hint" style={{ display: "block" }}>
            Achats à son nom ({mad(ownTotal)}) et {c ? "au nom de sa société" : "de ses contacts"} ({mad(linkedTotal)}). Chaque facture garde son nom et son ICE.
          </span>
        </p>
      ) : null}

      {!c && !links.people.length && edit ? (
        <div style={{ marginTop: "0.75rem" }}>
          <p className="pro-hint">Ce client achète aussi au nom d'une société ? Rattachez-la : sa fiche apparaîtra ici avec ses achats.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "end" }}>
            <label className="pro-field">
              <span className="pro-label">Chercher la société</span>
              <input
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void search();
                  }
                }}
                placeholder="Nom, téléphone, e-mail…"
                value={q}
              />
            </label>
            <button className="pro-btn-line" disabled={busy || q.trim().length < 2} onClick={() => void search()} type="button">
              Chercher
            </button>
          </div>
          {found ? (
            found.length ? (
              <ul className="pro-list">
                {found.map((f) => (
                  <li key={f.id}>
                    <span className="pro-list-main">
                      <span className="pro-list-title">{f.name}</span>
                      <Figures r={f} />
                    </span>
                    <button
                      className="pro-btn"
                      disabled={busy}
                      onClick={() =>
                        void act(() => linkCompanyFn({ data: { companyId: f.id, personId: contactId } })).then((r) => {
                          if (r) {
                            setFound(null);
                            setQ("");
                            void router.invalidate();
                          }
                        })
                      }
                      type="button"
                    >
                      Rattacher
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-muted">Aucune société trouvée. Les sociétés sont les fiches de type « Entreprise » ou avec un ICE.</p>
            )
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
