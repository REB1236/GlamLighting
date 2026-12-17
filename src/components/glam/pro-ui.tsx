import "@/glam.css";
import "@/pro.css";

import { Link, useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** SQLite "YYYY-MM-DD HH:MM:SS" or ISO date → "20 nov. 2026". Deterministic on server and client. */
export function fmtDate(v: string | null | undefined, withTime = false) {
  if (!v) return "";
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!m) return v;
  const d = `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  return withTime && m[4] ? `${d}, ${m[4]} h ${m[5]}` : d;
}

export function fmtMoney(n: number | null | undefined) {
  if (n == null) return "";
  const [int, dec] = n.toFixed(2).split(".");
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, " ")},${dec} MAD`;
}

export function fmtSize(n: number | null | undefined) {
  if (!n) return "";
  return n > 1048576 ? `${(n / 1048576).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`;
}

export function errorText(e: unknown) {
  if (e instanceof Error) {
    try {
      const parsed = JSON.parse(e.message) as unknown;
      if (Array.isArray(parsed) && parsed[0]?.message) return String(parsed[0].message);
    } catch {
      /* plain message */
    }
    return e.message;
  }
  return "Une erreur est survenue.";
}

/** Runs a server call, shows its error, refreshes the page data on success. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function act<T>(fn: () => Promise<T>, opts: { refresh?: boolean } = {}) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (opts.refresh !== false) await router.invalidate();
      return r;
    } catch (e) {
      setError(errorText(e));
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { act, busy, error, setError };
}

export function formValues(form: HTMLFormElement) {
  const out: Record<string, string> = {};
  new FormData(form).forEach((v, k) => {
    if (typeof v === "string") out[k] = v;
  });
  return out;
}

export function opt(v: string | undefined) {
  return v && v.trim() ? v.trim() : undefined;
}

export function numOrNull(v: string | undefined) {
  if (v == null || v.trim() === "") return null;
  const n = Number(v.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function PageHead({ kicker, title, children, lead }: { kicker?: string; title: string; children?: ReactNode; lead?: ReactNode }) {
  return (
    <header className="pro-head">
      <div>
        {kicker ? <p className="pro-kicker">{kicker}</p> : null}
        <h1 className="pro-title">{title}</h1>
        {lead ? <p className="pro-lead">{lead}</p> : null}
      </div>
      {children ? <div className="pro-head-actions">{children}</div> : null}
    </header>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "ok"; children: ReactNode }) {
  return (
    <p className={`pro-notice pro-notice-${tone}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="pro-empty">
      <p className="pro-empty-title">{title}</p>
      {children ? <p>{children}</p> : null}
      {action}
    </div>
  );
}

const TONES: Record<string, string> = {
  accepte: "ok",
  active: "ok",
  annule: "muted",
  annulee: "muted",
  confirmee: "ink",
  devis_envoye: "brass",
  en_cours: "ink",
  en_etude: "ink",
  en_preparation: "ink",
  envoyee: "muted",
  expediee: "brass",
  livree: "ok",
  nouvelle: "brass",
  pending: "brass",
  refuse: "muted",
  rejected: "muted",
  suspended: "muted",
  termine: "ok",
  traitee: "ok",
};

export function Badge({ status, label }: { status: string; label: string }) {
  return <span className={`pro-badge pro-badge-${TONES[status] ?? "muted"}`}>{label}</span>;
}

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={wide ? "pro-field pro-field-wide" : "pro-field"}>
      <span className="pro-label">{label}</span>
      {children}
      {hint ? <span className="pro-hint">{hint}</span> : null}
    </label>
  );
}

export function Stat({ label, value, to, note }: { label: string; value: ReactNode; to?: string; note?: string }) {
  const inner = (
    <>
      <span className="pro-stat-value">{value}</span>
      <span className="pro-stat-label">{label}</span>
      {note ? <span className="pro-stat-note">{note}</span> : null}
    </>
  );
  return to ? (
    <Link className="pro-stat" to={to}>
      {inner}
    </Link>
  ) : (
    <div className="pro-stat">{inner}</div>
  );
}

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="pro-dialog-backdrop" onClick={onClose} onKeyDown={(e) => e.key === "Escape" && onClose()} role="presentation">
      <div aria-label={title} aria-modal="true" className="pro-dialog" onClick={(e) => e.stopPropagation()} role="dialog">
        <div className="pro-dialog-head">
          <h2>{title}</h2>
          <button aria-label="Fermer" className="pro-icon-btn" onClick={onClose} type="button">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function whatsappLink(number: string | null | undefined, text?: string) {
  if (!number) return null;
  const n = number.replace(/[^0-9]/g, "");
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function Pager({ page, pages, to }: { page: number; pages: number; to: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="pro-pager">
      {page > 1 ? <a href={to(page - 1)}>← Précédent</a> : <span />}
      <span>
        Page {page} sur {pages}
      </span>
      {page < pages ? <a href={to(page + 1)}>Suivant →</a> : <span />}
    </nav>
  );
}

export interface PriceInfo {
  amount: number | null;
  basis: "pro" | "remise" | "public" | null;
  publicPrice: number | null;
  discountPct: number | null;
  availability: string;
  leadTime: string | null;
}

export function PriceBlock({ pro, compact }: { pro: PriceInfo; compact?: boolean }) {
  if (pro.amount == null)
    return <span className="pro-price pro-price-ask">{compact ? "Prix sur demande" : "Prix sur demande, réponse de votre conseiller"}</span>;
  const label = pro.basis === "pro" ? "Prix pro" : pro.basis === "remise" ? `Votre prix (−${String(pro.discountPct).replace(".", ",")} %)` : "Prix public";
  return (
    <span className="pro-price">
      <span className="pro-price-label">{label}</span>
      <span className="pro-price-amount">{fmtMoney(pro.amount)}</span>
      {pro.basis === "remise" && pro.publicPrice && !compact ? <s className="pro-price-was">{fmtMoney(pro.publicPrice)}</s> : null}
    </span>
  );
}
