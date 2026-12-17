import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { fmtDate, fmtMoney, formValues, Notice, numOrNull, PageHead, Pager, useAction } from "@/components/glam/pro-ui";
import { brands } from "@/glam-catalog";
import { adminPricesFn, setPriceFn } from "@/lib/pro/admin.functions";
import { searchText } from "@/lib/search-param";
import { SortSelect } from "@/components/glam/admin-ui";
import { PRICE_SORTS } from "@/lib/admin/sort-options";

export const Route = createFileRoute("/pro/_espace/admin/tarifs")({
  validateSearch: z.object({
    marque: z.string().max(40).optional().catch(undefined),
    page: z.coerce.number().int().min(1).optional().catch(undefined),
    q: searchText().optional().catch(undefined),
    renseignes: z.boolean().optional().catch(undefined),
    sort: z.string().max(20).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => adminPricesFn({ data: { brand: deps.marque, only: deps.renseignes, page: deps.page, q: deps.q, sort: deps.sort || undefined } }),
  head: () => ({ meta: [{ title: "Tarifs et disponibilités · Administration | GLAM lighting" }] }),
  component: Prices,
});

type Item = Awaited<ReturnType<typeof adminPricesFn>>["items"][number];

function Row({ it }: { it: Item }) {
  const { act, busy, error } = useAction();
  const [ok, setOk] = useState(false);
  return (
    <tr>
      <td>
        <span className="pro-rowlink">
          <span className="pro-thumb">{it.img ? <img alt="" loading="lazy" src={it.img} /> : null}</span>
          <span>
            <a href={`/pro/catalogue/${it.slug}`}>{it.name}</a>
            <span className="pro-list-meta">
              {it.brand} · {it.type} · {it.ref || "sans réf."} · stock {it.stock}
            </span>
            {error ? <span className="pro-list-meta">{error}</span> : null}
          </span>
        </span>
      </td>
      <td className="num">{it.publicPrice != null ? fmtMoney(it.publicPrice) : "—"}</td>
      <td colSpan={4}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            const r = await act(() => setPriceFn({ data: { availability: v.availability, lead_time: v.lead_time, price_ht: numOrNull(v.price), productId: it.id } }));
            if (r) setOk(true);
          }}
          style={{ display: "grid", gap: "0.5rem", gridTemplateColumns: "8rem minmax(9rem,1fr) minmax(8rem,1fr) auto" }}
        >
          <input aria-label="Prix pro HT" defaultValue={it.row?.price_ht ?? ""} inputMode="decimal" name="price" onChange={() => setOk(false)} placeholder="Prix pro HT" />
          <input aria-label="Disponibilité" defaultValue={it.row?.availability ?? ""} name="availability" onChange={() => setOk(false)} placeholder={it.stock > 0 ? "En stock au showroom" : "Sur commande"} />
          <input aria-label="Délai" defaultValue={it.row?.lead_time ?? ""} name="lead_time" onChange={() => setOk(false)} placeholder="Délai, ex. 6 semaines" />
          <button className="pro-btn-line" disabled={busy} type="submit">
            {ok ? "✓" : "OK"}
          </button>
        </form>
        {it.row ? <span className="pro-list-meta">Modifié le {fmtDate(it.row.updated_at)}</span> : null}
      </td>
    </tr>
  );
}

function Prices() {
  const d = Route.useLoaderData();
  const s = Route.useSearch();
  const url = (o: Record<string, string | number | boolean | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ marque: s.marque, q: s.q, renseignes: s.renseignes, sort: s.sort, ...o })) if (v) sp.set(k, String(v));
    return `/pro/admin/tarifs?${sp.toString()}`;
  };
  return (
    <>
      <PageHead
        kicker="Administration"
        lead="Le prix pro HT remplace le prix public dans l'espace pro ; la remise du client s'y applique ensuite. Laissez vide pour afficher le prix public (ou « sur demande »). Sans disponibilité saisie, le stock importé de la boutique est utilisé."
        title="Tarifs et disponibilités"
      />
      <Notice>{d.set} référence(s) avec un tarif ou une disponibilité saisis.</Notice>
      <form action="/pro/admin/tarifs" className="pro-toolbar" method="get">
        <input defaultValue={s.q} name="q" placeholder="Nom, référence…" type="search" />
        <select defaultValue={s.marque ?? ""} name="marque">
          <option value="">Toutes les marques</option>
          {brands.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
        <label className="pro-check" style={{ alignItems: "center" }}>
          <input defaultChecked={s.renseignes} name="renseignes" type="checkbox" value="true" />
          <span>Déjà renseignés</span>
        </label>
        <SortSelect options={PRICE_SORTS} value={s.sort} />
        <button className="pro-btn" type="submit">
          Filtrer
        </button>
      </form>
      <div className="pro-table-wrap">
        <table className="pro-table" data-nosort="">
          <thead>
            <tr>
              <th>Référence</th>
              <th className="num">Prix public</th>
              <th colSpan={4}>Prix pro HT · disponibilité · délai</th>
            </tr>
          </thead>
          <tbody>
            {d.items.map((it) => (
              <Row it={it} key={it.id} />
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={d.page} pages={d.pages} to={(p) => url({ page: p })} />
    </>
  );
}
