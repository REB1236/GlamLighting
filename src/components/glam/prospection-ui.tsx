import { Link } from "@tanstack/react-router";

import { mad } from "@/components/glam/admin-ui";
import { fmtDate, whatsappLink } from "@/components/glam/pro-ui";
import { CONTACT_KINDS } from "@/lib/admin/options";
import type { QueueItem } from "@/lib/admin/prospection.functions";
import { CALL_OUTCOMES, FOLLOWUP_DAYS, PROSPECT_STAGES, RECOVERY_SOURCE, SEQUENCE_STAGES } from "@/lib/admin/prospection-options";

/** 06 12 34 56 78 → tel:+212612345678 */
export function telLink(p: string | null | undefined) {
  const d = (p ?? "").replace(/\D/g, "");
  if (!d) return null;
  const n = d.startsWith("212") ? d : d.startsWith("0") ? `212${d.slice(1)}` : d;
  return `tel:+${n}`;
}

/** WhatsApp only works on mobile numbers (06 / 07): a landline gets no link. */
export function waLink(p: string | null | undefined, text?: string) {
  const d = (p ?? "").replace(/\D/g, "");
  if (!d) return null;
  const n = d.startsWith("212") ? d : d.startsWith("0") ? `212${d.slice(1)}` : d;
  if (!/^212[67]\d{8}$/.test(n)) return null;
  return whatsappLink(n, text);
}

/** Number to dial: the main phone, else the mobile. */
export function dialNumber(p: { phone: string | null; mobile?: string | null }) {
  return p.phone || p.mobile || null;
}

/** WhatsApp number: the mobile column first, else the main phone when it is a mobile. */
export function whatsappNumber(p: { phone: string | null; mobile?: string | null }) {
  if (waLink(p.mobile)) return p.mobile ?? null;
  if (waLink(p.phone)) return p.phone;
  return null;
}

/** "Relance J7" when the prospect is in the follow-up sequence. */
export function stepLabel(p: { stage: string; seq_step?: number | null; next_call_at?: string | null }) {
  if (!(SEQUENCE_STAGES as readonly string[]).includes(p.stage) || !p.next_call_at) return null;
  const d = FOLLOWUP_DAYS[p.seq_step ?? 0];
  return d ? `Relance J${d}` : null;
}

/** A person attached to their company is called by their own name; otherwise the company (cabinet, hotel…) comes first. */
export function prospectName(p: { company: string | null; first_name: string | null; last_name: string | null; company_contact_id?: number | null }) {
  const person = [p.first_name, p.last_name].filter(Boolean).join(" ");
  return (p.company_contact_id && person) || p.company || person || "Sans nom";
}

export function kindLabel(k: string) {
  return CONTACT_KINDS[k as keyof typeof CONTACT_KINDS] ?? k;
}

export function stageLabel(s: string) {
  return PROSPECT_STAGES[s as keyof typeof PROSPECT_STAGES] ?? s;
}

export function outcomeLabel(o: string | null) {
  return o ? (CALL_OUTCOMES[o as keyof typeof CALL_OUTCOMES] ?? o) : "";
}

export function QueueList({ items, today, empty }: { items: QueueItem[]; today: string; empty: string }) {
  if (!items.length) return <p className="pro-muted">{empty}</p>;
  return (
    <ul className="pro-list">
      {items.map((p) => {
        const tel = telLink(dialNumber(p));
        const step = stepLabel(p);
        const late = p.next_call_at && p.next_call_at < today;
        return (
          <li key={p.contact_id}>
            <span className="pro-list-main">
              <Link params={{ id: String(p.contact_id) }} to="/pro/admin/prospection/$id">
                {prospectName(p)}
              </Link>
              <span className="pro-list-meta">
                {kindLabel(p.kind)}
                {p.city ? ` · ${p.city}` : ""}
                {p.company && p.first_name ? ` · ${p.company_contact_id ? p.company : [p.first_name, p.last_name].filter(Boolean).join(" ")}` : ""}
              </span>
              {p.ca ? (
                <span className="pro-list-meta">
                  <strong>{mad(p.ca)}</strong> achetés · dernier achat le {fmtDate(p.last_buy)}
                </span>
              ) : null}
              <span className="pro-list-meta">
                {p.source_label === RECOVERY_SOURCE ? "Client à relancer · " : ""}
                {step ?? stageLabel(p.stage)}
                {p.attempts ? ` · ${p.attempts} appel(s) sans réponse` : ""}
                {p.last_outcome ? ` · dernier appel : ${outcomeLabel(p.last_outcome)}` : ""}
                {p.next_call_at ? (
                  <span className={late ? "ax-red" : ""}>{` · prévu le ${fmtDate(p.next_call_at)}`}</span>
                ) : null}
              </span>
              {p.why ? <span className="pro-list-meta">{p.why.slice(0, 160)}</span> : null}
            </span>
            <span className="pro-head-actions">
              {tel ? (
                <a className="pro-btn-line" href={tel}>
                  Appeler
                </a>
              ) : null}
              <Link className="pro-btn" params={{ id: String(p.contact_id) }} to="/pro/admin/prospection/$id">
                Ouvrir la fiche
              </Link>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
