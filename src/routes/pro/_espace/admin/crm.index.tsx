import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { ExportButton, Filters, mad, Options, SortSelect } from "@/components/glam/admin-ui";
import { Badge, Empty, fmtDate, PageHead, Pager, whatsappLink } from "@/components/glam/pro-ui";
import { contactName, contactsFn } from "@/lib/admin/crm.functions";
import { exportFn } from "@/lib/admin/import.functions";
import { CONTACT_KINDS, CONTACT_STATUS } from "@/lib/admin/options";
import { can } from "@/lib/pro/perms";
import { CONTACT_SORTS } from "@/lib/admin/sort-options";
import { searchText } from "@/lib/search-param";

export const Route = createFileRoute("/pro/_espace/admin/crm/")({
  validateSearch: z.object({
    kind: z.string().max(20).optional().catch(undefined),
    page: z.coerce.number().int().min(1).optional().catch(undefined),
    q: searchText().optional().catch(undefined),
    sort: z.string().max(20).optional().catch(undefined),
    status: z.string().max(20).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => contactsFn({ data: { ...deps, kind: deps.kind || undefined, q: deps.q || undefined, sort: deps.sort || undefined, status: deps.status || undefined } }),
  head: () => ({ meta: [{ title: "CRM · Administration | GLAM lighting" }] }),
  component: Contacts,
});

function Contacts() {
  const d = Route.useLoaderData();
  const s = Route.useSearch();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "crm", "edit");
  const qs = (p: number) => `/pro/admin/crm?${new URLSearchParams({ ...(s.q ? { q: s.q } : {}), ...(s.status ? { status: s.status } : {}), ...(s.kind ? { kind: s.kind } : {}), ...(s.sort ? { sort: s.sort } : {}), page: String(p) })}`;
  return (
    <>
      <PageHead kicker="CRM & clients" lead="Particuliers, architectes, décorateurs et entreprises : tous les contacts du showroom, avec l'historique des échanges et des achats." title="Contacts et prospects">
        <ExportButton filename="glam-contacts.xlsx" load={() => exportFn({ data: { type: "contacts" } })} />
        {edit ? (
          <>
            <Link className="pro-btn-line" search={{ type: "contacts" }} to="/pro/admin/import">
              Importer
            </Link>
            <Link className="pro-btn" params={{ id: "nouveau" }} to="/pro/admin/crm/$id">
              Nouveau contact
            </Link>
          </>
        ) : null}
      </PageHead>
      <div className="pro-chips" style={{ marginBottom: "1rem" }}>
        <a aria-pressed={!s.status} href="/pro/admin/crm">
          Tous ({Object.values(d.counts).reduce((a, b) => a + b, 0)})
        </a>
        {Object.entries(CONTACT_STATUS).map(([k, v]) => (
          <a aria-pressed={s.status === k} href={`/pro/admin/crm?status=${k}`} key={k}>
            {v} ({d.counts[k] ?? 0})
          </a>
        ))}
      </div>
      <Filters action="/pro/admin/crm">
        <input aria-label="Rechercher" defaultValue={s.q} name="q" placeholder="Nom, société, téléphone, ville…" type="search" />
        <select aria-label="Type" defaultValue={s.kind ?? ""} name="kind">
          <Options empty="Tous les types" options={CONTACT_KINDS} />
        </select>
        <SortSelect options={CONTACT_SORTS} value={s.sort} />
        {s.status ? <input name="status" type="hidden" value={s.status} /> : null}
      </Filters>
      {d.rows.length ? (
        <div className="pro-table-wrap">
          <table className="pro-table" data-nosort="">
            <thead>
              <tr>
                <th>Contact</th>
                <th>Type</th>
                <th>Téléphone</th>
                <th>Ville</th>
                <th>Suivi par</th>
                <th>Prochaine relance</th>
                <th className="num">Achats</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((c) => {
                const wa = whatsappLink(c.phone?.replace(/^0/, "212"));
                return (
                  <tr key={c.id}>
                    <td>
                      <Link params={{ id: String(c.id) }} to="/pro/admin/crm/$id">
                        {contactName(c)}
                      </Link>
                      {c.company && (c.first_name || c.last_name) ? <div className="pro-muted pro-small">{c.company}</div> : null}
                    </td>
                    <td>{CONTACT_KINDS[c.kind as keyof typeof CONTACT_KINDS] ?? c.kind}</td>
                    <td>
                      {c.phone ? (
                        <>
                          <a href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a>
                          {wa ? (
                            <a className="ax-wa" href={wa} rel="noreferrer" target="_blank">
                              WhatsApp
                            </a>
                          ) : null}
                        </>
                      ) : (
                        ""
                      )}
                    </td>
                    <td>{c.city ?? ""}</td>
                    <td>{c.owner ?? ""}</td>
                    <td className={c.next_due && c.next_due < new Date().toISOString().slice(0, 10) ? "ax-red" : ""}>{c.next_due ? fmtDate(c.next_due) : ""}</td>
                    <td className="num">{c.sales_total ? mad(c.sales_total) : ""}</td>
                    <td>
                      <Badge label={CONTACT_STATUS[c.status as keyof typeof CONTACT_STATUS] ?? c.status} status={c.status === "client" ? "active" : c.status === "prospect" ? "pending" : "suspended"} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title={s.q || s.status || s.kind ? "Aucun contact ne correspond" : "Aucun contact pour l'instant"}>
          {edit ? "Ajoutez vos clients du showroom et vos prospects, ou importez votre liste depuis Excel." : null}
        </Empty>
      )}
      <Pager page={d.page} pages={d.pages} to={qs} />
    </>
  );
}
