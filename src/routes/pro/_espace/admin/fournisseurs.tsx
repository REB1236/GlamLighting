import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { ReadOnlyNote } from "@/components/glam/admin-ui";
import { Badge, Empty, formValues, Notice, PageHead, useAction, whatsappLink } from "@/components/glam/pro-ui";
import { saveSupplierFn, suppliersFn } from "@/lib/admin/stock.functions";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/fournisseurs")({
  loader: () => suppliersFn(),
  head: () => ({ meta: [{ title: "Fournisseurs · Stocks | GLAM lighting" }] }),
  component: Suppliers,
});

type S = Awaited<ReturnType<typeof suppliersFn>>[number];

function SupplierForm({ s, onDone }: { s?: S; onDone: () => void }) {
  const { act, busy, error } = useAction();
  return (
    <form
      className="pro-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        const r = await act(() =>
          saveSupplierFn({
            data: {
              active: v.active === "on",
              brands: v.brands,
              contact_name: v.contact_name,
              country: v.country,
              currency: (v.currency || "MAD").toUpperCase(),
              email: v.email,
              id: s?.id ?? 0,
              lead_time: v.lead_time,
              name: v.name ?? "",
              notes: v.notes,
              payment_terms: v.payment_terms,
              phone: v.phone,
            },
          }),
        );
        if (r) onDone();
      }}
    >
      {error ? (
        <div className="pro-field-wide">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}
      <label className="pro-field">
        <span className="pro-label">Nom</span>
        <input defaultValue={s?.name} name="name" placeholder="Ex. Masiero Group" required />
      </label>
      <label className="pro-field">
        <span className="pro-label">Marques fournies</span>
        <input defaultValue={s?.brands ?? ""} name="brands" placeholder="Masiero" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Contact</span>
        <input defaultValue={s?.contact_name ?? ""} name="contact_name" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Pays</span>
        <input defaultValue={s?.country ?? ""} name="country" placeholder="Italie" />
      </label>
      <label className="pro-field">
        <span className="pro-label">E-mail</span>
        <input defaultValue={s?.email ?? ""} name="email" type="email" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Téléphone / WhatsApp</span>
        <input defaultValue={s?.phone ?? ""} name="phone" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Devise</span>
        <input defaultValue={s?.currency ?? "MAD"} maxLength={3} name="currency" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Délai habituel</span>
        <input defaultValue={s?.lead_time ?? ""} name="lead_time" placeholder="6 à 8 semaines" />
      </label>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Conditions de paiement</span>
        <input defaultValue={s?.payment_terms ?? ""} name="payment_terms" placeholder="30 % à la commande, solde avant expédition" />
      </label>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Notes</span>
        <textarea defaultValue={s?.notes ?? ""} name="notes" rows={2} />
      </label>
      <label className="pro-check">
        <input defaultChecked={s ? Boolean(s.active) : true} name="active" type="checkbox" />
        <span>Actif</span>
      </label>
      <div className="pro-form-actions">
        <button className="pro-btn" disabled={busy} type="submit">
          Enregistrer
        </button>
        <button className="pro-btn-line" onClick={onDone} type="button">
          Annuler
        </button>
      </div>
    </form>
  );
}

function Suppliers() {
  const list = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "stocks", "edit");
  const [open, setOpen] = useState<number | "new" | null>(null);
  return (
    <>
      <PageHead kicker="Stocks & achats" lead="Fabricants et distributeurs : contacts, conditions et délais, pour préparer vos commandes." title="Fournisseurs">
        {edit ? (
          <>
            <Link className="pro-btn-line" search={{ type: "fournisseurs" }} to="/pro/admin/import">
              Importer
            </Link>
            <button className="pro-btn" onClick={() => setOpen("new")} type="button">
              Ajouter un fournisseur
            </button>
          </>
        ) : null}
      </PageHead>
      <ReadOnlyNote show={!edit} />
      {open === "new" ? (
        <section className="pro-panel">
          <h2 className="pro-h2">Nouveau fournisseur</h2>
          <SupplierForm onDone={() => setOpen(null)} />
        </section>
      ) : null}
      {list.length ? (
        list.map((s) => (
          <section className="pro-panel" key={s.id}>
            {open === s.id ? (
              <SupplierForm onDone={() => setOpen(null)} s={s} />
            ) : (
              <div className="pro-panel-head" style={{ marginBottom: 0 }}>
                <span className="pro-list-main">
                  <span className="pro-list-title" style={{ fontFamily: "var(--g-serif)", fontSize: "1.35rem" }}>
                    {s.name}
                  </span>
                  <span className="pro-list-meta">{[s.brands, s.country, s.currency, s.lead_time].filter(Boolean).join(" · ")}</span>
                  <span className="pro-list-meta">
                    {[s.contact_name, s.email, s.phone].filter(Boolean).join(" · ")}
                    {s.phone && whatsappLink(s.phone) ? (
                      <>
                        {" · "}
                        <a href={whatsappLink(s.phone) ?? "#"} rel="noreferrer" target="_blank">
                          WhatsApp
                        </a>
                      </>
                    ) : null}
                  </span>
                  {s.payment_terms ? <span className="pro-list-meta">{s.payment_terms}</span> : null}
                  <span className="pro-list-meta">
                    {s.purchases} achat(s) · {s.items} article(s) en stock
                  </span>
                </span>
                <span className="pro-head-actions">
                  {!s.active ? <Badge label="Inactif" status="suspended" /> : null}
                  {edit ? (
                    <button className="pro-btn-line" onClick={() => setOpen(s.id)} type="button">
                      Modifier
                    </button>
                  ) : null}
                </span>
              </div>
            )}
          </section>
        ))
      ) : open !== "new" ? (
        <Empty title="Aucun fournisseur">Ajoutez vos fabricants pour suivre vos commandes d'achat.</Empty>
      ) : null}
    </>
  );
}
