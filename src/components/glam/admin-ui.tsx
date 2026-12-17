import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { findArticleFn } from "@/lib/admin/stock.functions";
import { contactSearchFn } from "@/lib/admin/sales.functions";

import { fmtMoney } from "./pro-ui";

export function money(n: number | null | undefined) {
  return n == null ? "—" : fmtMoney(n);
}

/** Whole MAD, for big figures. */
export function mad(n: number | null | undefined) {
  if (n == null) return "—";
  return `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} MAD`;
}

export function pct(n: number | null | undefined) {
  return n == null ? "—" : `${Math.round(n * 100)} %`;
}

export function todayIso() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
}

export function Delta({ now, before, invert }: { now: number; before: number; invert?: boolean }) {
  if (!before) return null;
  const d = (now - before) / Math.abs(before);
  const up = d >= 0;
  const good = invert ? !up : up;
  return (
    <span className={`ax-delta ${good ? "ax-delta-up" : "ax-delta-down"}`}>
      {up ? "+" : "−"}
      {Math.abs(Math.round(d * 100))} %
    </span>
  );
}

export function Kpi({ label, value, note, to, delta, tone }: { label: string; value: ReactNode; note?: ReactNode; to?: string; delta?: ReactNode; tone?: "alert" | "ok" }) {
  const inner = (
    <>
      <span className="ax-kpi-label">{label}</span>
      <span className="ax-kpi-value">{value}</span>
      {delta || note ? (
        <span className="ax-kpi-note">
          {delta}
          {note ? <span>{note}</span> : null}
        </span>
      ) : null}
    </>
  );
  const cls = `ax-kpi${tone ? ` ax-kpi-${tone}` : ""}`;
  return to ? (
    <Link className={cls} to={to}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function Bars({ data, format = mad }: { data: { label: string; value: number; note?: string; href?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="pro-muted">Pas encore de données sur la période.</p>;
  return (
    <ul className="ax-bars">
      {data.map((d) => (
        <li key={d.label}>
          <span className="ax-bars-label">{d.href ? <a href={d.href}>{d.label}</a> : d.label}</span>
          <span className="ax-bars-track" aria-hidden="true">
            <span style={{ width: `${Math.max(2, (d.value / max) * 100)}%` }} />
          </span>
          <span className="ax-bars-value">
            {format(d.value)}
            {d.note ? <small>{d.note}</small> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Columns({ data, format = mad, height = 140 }: { data: { label: string; value: number; sub?: number }[]; format?: (n: number) => string; height?: number }) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.sub ?? 0)));
  if (!data.length) return <p className="pro-muted">Pas encore de données.</p>;
  return (
    <div className="ax-cols" style={{ height }}>
      {data.map((d) => (
        <div className="ax-col" key={d.label} title={`${d.label} : ${format(d.value)}`}>
          <span className="ax-col-bar" style={{ height: `${(d.value / max) * 100}%` }} />
          {d.sub != null ? <span className="ax-col-sub" style={{ height: `${(Math.max(0, d.sub) / max) * 100}%` }} /> : null}
          <span className="ax-col-label">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Options({ options, empty }: { options: Record<string, string>; empty?: string }) {
  return (
    <>
      {empty != null ? <option value="">{empty}</option> : null}
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </>
  );
}

function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export type Article = Awaited<ReturnType<typeof findArticleFn>>[number];

/** Search box over the catalogue and the stock; calls onPick with the chosen article. */
export function ArticlePicker({ onPick, placeholder = "Chercher un produit : nom, référence, marque…" }: { onPick: (a: Article) => void; placeholder?: string }) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [hits, setHits] = useState<Article[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    if (dq.trim().length < 2) {
      setHits([]);
      return;
    }
    findArticleFn({ data: { q: dq } })
      .then((r) => alive && setHits(r))
      .catch(() => alive && setHits([]));
    return () => {
      alive = false;
    };
  }, [dq]);
  return (
    <div className="ax-picker">
      <input
        aria-label="Chercher un produit"
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        type="search"
        value={q}
      />
      {open && hits.length ? (
        <ul className="ax-picker-list" role="listbox">
          {hits.map((h) => (
            <li key={h.key}>
              <button
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPick(h);
                  setQ("");
                  setHits([]);
                }}
                type="button"
              >
                {h.img ? <img alt="" src={h.img} /> : <span className="ax-picker-noimg" />}
                <span>
                  <strong>{h.label}</strong>
                  <small>{[h.brand, h.ref, h.qty != null ? `${h.qty} en stock` : "hors stock", h.price != null ? money(h.price) : null].filter(Boolean).join(" · ")}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type ContactHit = Awaited<ReturnType<typeof contactSearchFn>>[number];

export function ContactPicker({ value, onChange }: { value: { id: number; name: string } | null; onChange: (v: { id: number; name: string } | null) => void }) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [hits, setHits] = useState<ContactHit[]>([]);
  useEffect(() => {
    let alive = true;
    if (dq.trim().length < 2) {
      setHits([]);
      return;
    }
    contactSearchFn({ data: { q: dq } })
      .then((r) => alive && setHits(r))
      .catch(() => alive && setHits([]));
    return () => {
      alive = false;
    };
  }, [dq]);
  if (value)
    return (
      <div className="ax-chip-value">
        <a href={`/pro/admin/crm/${value.id}`}>{value.name}</a>
        <button className="pro-btn-line" onClick={() => onChange(null)} type="button">
          Changer
        </button>
      </div>
    );
  return (
    <div className="ax-picker">
      <input aria-label="Chercher un contact" onChange={(e) => setQ(e.target.value)} placeholder="Nom, société ou téléphone…" type="search" value={q} />
      {hits.length ? (
        <ul className="ax-picker-list">
          {hits.map((h) => {
            const name = [h.first_name, h.last_name].filter(Boolean).join(" ") || h.company || "Contact";
            return (
              <li key={h.id}>
                <button onClick={() => onChange({ id: h.id, name })} type="button">
                  <span>
                    <strong>{name}</strong>
                    <small>{[h.company && name !== h.company ? h.company : null, h.phone, h.city].filter(Boolean).join(" · ")}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/** Downloads rows as a real Excel file. */
export async function downloadXlsx(rows: Record<string, string | number | null>[], filename: string) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  if (!rows.length) rows = [{ Information: "Aucune donnée" }];
  const headers = Object.keys(rows[0]);
  const data = [
    headers.map((h) => ({ fontWeight: "bold" as const, value: h })),
    ...rows.map((r) => headers.map((h) => r[h] ?? null)),
  ];
  await writeXlsxFile(data as never).toFile(filename);
}

export function ExportButton({ load, filename, label = "Exporter en Excel" }: { load: () => Promise<Record<string, string | number | null>[]>; filename: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="pro-btn-line"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await downloadXlsx(await load(), filename);
        } finally {
          setBusy(false);
        }
      }}
      type="button"
    >
      {busy ? "Préparation…" : label}
    </button>
  );
}

/** A GET search form whose fields become the page address (so filters survive a refresh). */
export function Filters({ children, action }: { children: ReactNode; action: string }) {
  return (
    <form action={action} className="ax-filters" method="get">
      {children}
      <button className="pro-btn-line" type="submit">
        Filtrer
      </button>
    </form>
  );
}

export function useAutoFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => ref.current?.focus(), []);
  return ref;
}

export function ReadOnlyNote({ show }: { show: boolean }) {
  if (!show) return null;
  return <p className="ax-readonly">Consultation seule : votre accès ne permet pas de modifier cette rubrique.</p>;
}

/** "Trier par" menu of a filter bar: applies at once. The first choice is the list's default order. */
export function SortSelect({ value, options }: { value?: string; options: Record<string, string> }) {
  const keys = Object.keys(options);
  return (
    <select aria-label="Trier par" defaultValue={value && keys.includes(value) ? value : keys[0]} name="sort" onChange={(e) => e.currentTarget.form?.requestSubmit()}>
      {keys.map((k) => (
        <option key={k} value={k}>
          {options[k]}
        </option>
      ))}
    </select>
  );
}
