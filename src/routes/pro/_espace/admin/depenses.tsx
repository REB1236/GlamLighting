import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Kpi, mad, money, Options, ReadOnlyNote, todayIso } from "@/components/glam/admin-ui";
import { Empty, fmtDate, formValues, Notice, numOrNull, PageHead, useAction } from "@/components/glam/pro-ui";
import { deleteExpenseFn, expensesFn, saveExpenseFn } from "@/lib/admin/finance.functions";
import { EXPENSE_CATEGORIES } from "@/lib/admin/options";
import { can } from "@/lib/pro/perms";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const Route = createFileRoute("/pro/_espace/admin/depenses")({
  validateSearch: z.object({ from: day.optional().catch(undefined), to: day.optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => expensesFn({ data: deps }),
  head: () => ({ meta: [{ title: "Dépenses · Finance | GLAM lighting" }] }),
  component: Expenses,
});

type Row = Awaited<ReturnType<typeof expensesFn>>["rows"][number];

function Expenses() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "finance", "edit");
  const { act, busy, error } = useAction();
  const [editing, setEditing] = useState<Row | null>(null);
  const [formKey, setFormKey] = useState(0);
  return (
    <>
      <PageHead kicker="Finance & reporting" lead="Loyer, salaires, électricité, publicité, transport, douane… Ce que vous saisissez ici entre dans le résultat estimé." title="Dépenses">
        {edit ? (
          <Link className="pro-btn-line" search={{ type: "depenses" }} to="/pro/admin/import">
            Importer
          </Link>
        ) : null}
      </PageHead>
      <ReadOnlyNote show={!edit} />
      <form action="/pro/admin/depenses" className="ax-filters" method="get">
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
        <Kpi label="Total de la période" note={`${d.rows.length} dépense(s)`} value={mad(d.total)} />
      </div>
      <div className="pro-grid-2">
        {edit ? (
          <section className="pro-panel">
            <h2 className="pro-h2">{editing ? "Modifier la dépense" : "Nouvelle dépense"}</h2>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <form
              className="pro-form"
              key={formKey}
              onSubmit={async (e) => {
                e.preventDefault();
                const v = formValues(e.currentTarget);
                const r = await act(() =>
                  saveExpenseFn({
                    data: {
                      amount: numOrNull(v.amount) ?? 0,
                      category: v.category as keyof typeof EXPENSE_CATEGORIES,
                      id: editing?.id ?? 0,
                      label: v.label ?? "",
                      notes: v.notes,
                      spent_at: v.spent_at ?? todayIso(),
                      supplier_id: v.supplier_id ? Number(v.supplier_id) : null,
                    },
                  }),
                );
                if (r) {
                  setEditing(null);
                  setFormKey((k) => k + 1);
                }
              }}
            >
              <label className="pro-field">
                <span className="pro-label">Date</span>
                <input defaultValue={editing?.spent_at ?? todayIso()} name="spent_at" required type="date" />
              </label>
              <label className="pro-field">
                <span className="pro-label">Poste</span>
                <select defaultValue={editing?.category ?? "autre"} name="category">
                  <Options options={EXPENSE_CATEGORIES} />
                </select>
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Libellé</span>
                <input defaultValue={editing?.label ?? ""} name="label" placeholder="Ex. Loyer novembre" required />
              </label>
              <label className="pro-field">
                <span className="pro-label">Montant (MAD)</span>
                <input defaultValue={editing?.amount ?? ""} inputMode="decimal" name="amount" required />
              </label>
              <label className="pro-field">
                <span className="pro-label">Fournisseur (facultatif)</span>
                <select defaultValue={editing?.supplier_id ? String(editing.supplier_id) : ""} name="supplier_id">
                  <option value="">—</option>
                  {d.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Notes</span>
                <input defaultValue={editing?.notes ?? ""} name="notes" />
              </label>
              <div className="pro-form-actions">
                <button className="pro-btn" disabled={busy} type="submit">
                  Enregistrer
                </button>
                {editing ? (
                  <button
                    className="pro-btn-line"
                    onClick={() => {
                      setEditing(null);
                      setFormKey((k) => k + 1);
                    }}
                    type="button"
                  >
                    Annuler
                  </button>
                ) : null}
              </div>
            </form>
          </section>
        ) : null}
        <section className="pro-panel">
          <h2 className="pro-h2">
            Du {fmtDate(d.from)} au {fmtDate(d.to)}
          </h2>
          {d.rows.length ? (
            <ul className="pro-list">
              {d.rows.map((r) => (
                <li key={r.id}>
                  <span className="pro-list-main">
                    <span className="pro-list-title">{r.label}</span>
                    <span className="pro-list-meta">
                      {fmtDate(r.spent_at)} · {EXPENSE_CATEGORIES[r.category as keyof typeof EXPENSE_CATEGORIES] ?? r.category}
                      {r.supplier ? ` · ${r.supplier}` : ""}
                    </span>
                  </span>
                  <span className="pro-head-actions">
                    <strong>{money(r.amount)}</strong>
                    {edit ? (
                      <>
                        <button
                          className="pro-btn-line"
                          onClick={() => {
                            setEditing(r);
                            setFormKey((k) => k + 1);
                          }}
                          type="button"
                        >
                          Modifier
                        </button>
                        <button
                          aria-label="Supprimer"
                          className="pro-icon-btn"
                          onClick={() => window.confirm("Supprimer cette dépense ?") && act(() => deleteExpenseFn({ data: { id: r.id } }))}
                          type="button"
                        >
                          ×
                        </button>
                      </>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Aucune dépense sur la période" />
          )}
        </section>
      </div>
    </>
  );
}
