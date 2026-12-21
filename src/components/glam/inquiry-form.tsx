import { useEffect, useId, useRef, useState } from "react";

import { PROFILES, SLOTS } from "@/lib/site/inquiry-options";
import { track } from "@/lib/analytics";
import { submitInquiryFn } from "@/lib/site/inquiry.functions";
import { telHref, whatsappHref } from "@/lib/site/content";

import { useSiteChrome } from "./site-chrome";

type Kind = "rdv" | "renseignement";

function errorMessage(e: unknown): { field?: string; text: string } {
  if (e instanceof Error) {
    try {
      const parsed = JSON.parse(e.message) as { message?: string; path?: (string | number)[] }[];
      if (Array.isArray(parsed) && parsed[0]?.message) return { field: String(parsed[0].path?.[0] ?? ""), text: parsed[0].message };
    } catch {
      /* plain message */
    }
    if (/fetch|network|Failed/i.test(e.message)) return { text: "La connexion a échoué : votre demande n'a pas été envoyée. Vérifiez votre réseau et réessayez." };
    return { text: e.message };
  }
  return { text: "Votre demande n'a pas pu être enregistrée. Réessayez ou appelez-nous." };
}

function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
}

export function InquiryForm({
  kind,
  product,
  variant,
  brand,
  defaultProfile = "particulier",
  onDone,
}: {
  kind: Kind;
  defaultProfile?: keyof typeof PROFILES;
  product?: { id: number; label: string };
  variant?: string;
  brand?: string;
  onDone?: () => void;
}) {
  const id = useId();
  const site = useSiteChrome();
  const started = useRef(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; text: string } | null>(null);
  const [done, setDone] = useState<{ number: string; ackSent: boolean } | null>(null);
  const firstError = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) firstError.current?.focus();
  }, [error]);

  const wa = site.contact.whatsapp ? whatsappHref(site.contact.whatsapp, done ? `Bonjour, je reviens vers vous au sujet de ma demande ${done.number}.` : "Bonjour GLAM lighting, ") : null;

  if (done)
    return (
      <div aria-live="polite" className="glam-form-done" role="status">
        <p className="glam-eyebrow">Demande enregistrée</p>
        <p className="glam-form-done-title">Merci, votre demande n° {done.number} est bien arrivée.</p>
        <p>
          {kind === "rdv"
            ? "Un conseiller vous appelle pour confirmer le rendez-vous."
            : "Un conseiller vous répond rapidement, par téléphone ou par e-mail."}{" "}
          {done.ackSent ? "Un e-mail de confirmation vient de vous être envoyé." : null}
        </p>
        <p className="glam-form-done-links">
          <a href={telHref(site.contact.phone)}>Appeler le showroom · {site.contact.phone}</a>
          {wa ? (
            <a href={wa} rel="noreferrer" target="_blank">
              Continuer sur WhatsApp
            </a>
          ) : null}
        </p>
        {onDone ? (
          <button className="glam-link-btn" onClick={onDone} type="button">
            Fermer
          </button>
        ) : null}
      </div>
    );

  const fieldError = (name: string) =>
    error?.field === name ? (
      <span className="glam-field-error" id={`${id}-${name}-err`}>
        {error.text}
      </span>
    ) : null;
  const describedBy = (name: string) => (error?.field === name ? `${id}-${name}-err` : undefined);

  return (
    <form
      className="glam-form"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const v = (k: string) => {
          const x = f.get(k);
          return typeof x === "string" && x.trim() ? x.trim() : undefined;
        };
        setBusy(true);
        setError(null);
        try {
          const r = await submitInquiryFn({
            data: {
              city: v("city"),
              consent: f.get("consent") === "on" ? true : (false as unknown as true),
              elapsed: Date.now() - started.current,
              email: v("email"),
              kind,
              message: v("message"),
              name: v("name") ?? "",
              phone: v("phone"),
              preferred_date: v("preferred_date"),
              preferred_slot: v("preferred_slot") as keyof typeof SLOTS | undefined,
              product_id: product?.id,
              profile: v("profile") as keyof typeof PROFILES | undefined,
              source: typeof window !== "undefined" ? window.location.pathname : undefined,
              variant: variant ?? v("variant"),
              website: v("website"),
            },
          });
          if (r?.number) {
            if (!r.duplicate) track("generate_lead", { form: kind, page_path: window.location.pathname, product: product?.label, profile: v("profile") ?? "particulier" });
            setDone({ ackSent: Boolean(r.ackSent), number: r.number });
          }
          else setError({ text: "Votre demande n'a pas pu être enregistrée. Réessayez ou appelez-nous." });
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      {error && !error.field ? (
        <p className="glam-form-error" ref={firstError} role="alert" tabIndex={-1}>
          {error.text}
        </p>
      ) : null}
      {error?.field ? (
        <p className="glam-form-error" ref={firstError} role="alert" tabIndex={-1}>
          Vérifiez le champ indiqué : {error.text}
        </p>
      ) : null}
      {product ? (
        <p className="glam-form-product">
          Pièce : <strong>{product.label}</strong>
          {variant ? ` · ${variant}` : ""}
        </p>
      ) : null}
      <div className="glam-form-grid">
        <label className="glam-field">
          <span>Nom et prénom *</span>
          <input aria-describedby={describedBy("name")} aria-invalid={error?.field === "name"} autoComplete="name" maxLength={80} name="name" required />
          {fieldError("name")}
        </label>
        <label className="glam-field">
          <span>Téléphone {kind === "rdv" ? "*" : ""}</span>
          <input aria-describedby={describedBy("phone")} aria-invalid={error?.field === "phone"} autoComplete="tel" inputMode="tel" maxLength={30} name="phone" placeholder="06 …" required={kind === "rdv"} type="tel" />
          {fieldError("phone")}
        </label>
        <label className="glam-field">
          <span>E-mail {kind === "rdv" ? "" : "(ou téléphone)"}</span>
          <input aria-describedby={describedBy("email")} aria-invalid={error?.field === "email"} autoComplete="email" maxLength={160} name="email" type="email" />
          {fieldError("email")}
        </label>
        <label className="glam-field">
          <span>Ville</span>
          <input autoComplete="address-level2" maxLength={80} name="city" placeholder="Rabat" />
        </label>
        <label className="glam-field">
          <span>Vous êtes</span>
          <select defaultValue={defaultProfile} name="profile">
            {Object.entries(PROFILES).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        {kind === "rdv" ? (
          <>
            <label className="glam-field">
              <span>Date souhaitée *</span>
              <input aria-describedby={describedBy("preferred_date")} aria-invalid={error?.field === "preferred_date"} min={today()} name="preferred_date" required type="date" />
              {fieldError("preferred_date")}
            </label>
            <label className="glam-field">
              <span>Moment</span>
              <select defaultValue="" name="preferred_slot">
                <option value="">Indifférent</option>
                {Object.entries(SLOTS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : null}
        <label className="glam-field glam-field-wide">
          <span>{kind === "rdv" ? "Votre projet (facultatif)" : product ? "Votre question (facultatif)" : "Votre demande *"}</span>
          <textarea
            aria-describedby={describedBy("message")}
            aria-invalid={error?.field === "message"}
            defaultValue={brand ? `Je souhaite voir la collection ${brand} au showroom.` : undefined}
            maxLength={2000}
            name="message"
            placeholder={kind === "rdv" ? "Pièce, style, nombre de luminaires…" : "Référence, quantité, dimensions, délai, devis…"}
            rows={4}
          />
          {fieldError("message")}
        </label>
      </div>
      <div aria-hidden="true" className="glam-hp">
        <label>
          Ne pas remplir
          <input autoComplete="off" name="website" tabIndex={-1} />
        </label>
      </div>
      <label className="glam-consent">
        <input aria-describedby={describedBy("consent")} name="consent" required type="checkbox" />
        <span>
          J'accepte que GLAM lighting utilise ces informations pour répondre à ma demande et me recontacter. Elles ne sont ni vendues ni cédées.{" "}
          <a href="/confidentialite" target="_blank">
            Données personnelles
          </a>
        </span>
      </label>
      {fieldError("consent")}
      <button className="glam-cta-hero glam-form-submit" disabled={busy} type="submit">
        {busy ? "Envoi…" : kind === "rdv" ? "Demander le rendez-vous" : "Envoyer la demande"}
      </button>
      <p className="glam-form-note">* Champs obligatoires. Réponse par téléphone ou e-mail aux heures d'ouverture.</p>
    </form>
  );
}
