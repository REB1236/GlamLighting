import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { ReadOnlyNote } from "@/components/glam/admin-ui";
import { formValues, Notice, numOrNull, PageHead, useAction } from "@/components/glam/pro-ui";
import { backupFn, saveSettingsFn, settingsFn } from "@/lib/admin/settings.functions";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/parametres")({
  loader: () => settingsFn(),
  head: () => ({ meta: [{ title: "Paramètres · Administration | GLAM lighting" }] }),
  component: Settings,
});

const SERVICE_LABEL: Record<string, [string, string]> = {
  absent: ["Non configuré", "ax-brass"],
  ok: ["Actif", "ax-green"],
  refused: ["Clé refusée", "ax-brass"],
  unreachable: ["Injoignable", "ax-brass"],
};

function Status({ ok, label, hint }: { ok: boolean | string; label: string; hint: string }) {
  const [text, tone] = typeof ok === "string" ? (SERVICE_LABEL[ok] ?? SERVICE_LABEL.unreachable) : ok ? SERVICE_LABEL.ok : SERVICE_LABEL.absent;
  return (
    <li>
      <span className="pro-list-main">
        <span className="pro-list-title">{label}</span>
        <span className="pro-list-meta">{hint}</span>
      </span>
      <span className={tone}>{text}</span>
    </li>
  );
}

function Settings() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "settings", "edit");
  const { act, busy, error } = useAction();
  const [ok, setOk] = useState(false);
  const [saving, setSaving] = useState(false);
  const s = d.settings;
  const text = (name: keyof typeof s, label: string, opts: { wide?: boolean; placeholder?: string; type?: string } = {}) => (
    <label className={opts.wide ? "pro-field pro-field-wide" : "pro-field"}>
      <span className="pro-label">{label}</span>
      <input defaultValue={String(s[name] ?? "")} name={name} placeholder={opts.placeholder} type={opts.type ?? "text"} />
    </label>
  );
  return (
    <>
      <PageHead kicker="Paramètres" lead="Les informations de la société, la TVA utilisée dans les calculs, et les automatisations." title="Configuration du système" />
      <ReadOnlyNote show={!edit} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {ok ? <Notice tone="ok">Paramètres enregistrés.</Notice> : null}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setOk(false);
          const v = formValues(e.currentTarget);
          const r = await act(() =>
            saveSettingsFn({
              data: {
                address: v.address ?? "",
                autoFollowUpDays: v.autoFollow === "on" ? Math.round(numOrNull(v.autoFollowUpDays) ?? 7) : null,
                autoLowStock: v.autoLowStock === "on",
                city: v.city ?? "",
                cnss: v.cnss ?? "",
                currency: "MAD",
                defaultMinQty: numOrNull(v.defaultMinQty) != null ? Math.round(numOrNull(v.defaultMinQty) as number) : null,
                email: v.email ?? "",
                form: v.form ?? "",
                ice: v.ice ?? "",
                if: v.if ?? "",
                invoiceFooter: v.invoiceFooter ?? "",
                legalName: v.legalName ?? "",
                patente: v.patente ?? "",
                phone: v.phone ?? "",
                quoteValidityDays: Math.round(numOrNull(v.quoteValidityDays) ?? 30),
                rc: v.rc ?? "",
                tradeName: v.tradeName ?? "",
                vat: numOrNull(v.vat) ?? 20,
                website: v.website ?? "",
              },
            }),
          );
          if (r) setOk(true);
        }}
      >
        <fieldset className="ax-fieldset-plain" disabled={!edit}>
          <div className="pro-grid-2">
            <section className="pro-panel">
              <h2 className="pro-h2">Société</h2>
              <div className="pro-form">
                {text("tradeName", "Nom commercial")}
                {text("legalName", "Raison sociale")}
                {text("form", "Forme juridique", { placeholder: "SARL, SA…" })}
                {text("ice", "ICE")}
                {text("rc", "RC")}
                {text("if", "Identifiant fiscal (IF)")}
                {text("patente", "Patente")}
                {text("cnss", "CNSS")}
                {text("address", "Adresse", { wide: true })}
                {text("city", "Ville")}
                {text("phone", "Téléphone")}
                {text("email", "E-mail", { type: "email" })}
                {text("website", "Site internet")}
                <label className="pro-field pro-field-wide">
                  <span className="pro-label">Mentions en bas des documents</span>
                  <textarea defaultValue={s.invoiceFooter} name="invoiceFooter" rows={2} />
                </label>
              </div>
            </section>
            <div>
              <section className="pro-panel">
                <h2 className="pro-h2">Calculs et ventes</h2>
                <div className="pro-form">
                  <label className="pro-field">
                    <span className="pro-label">TVA (%)</span>
                    <input defaultValue={s.vat} inputMode="decimal" name="vat" />
                    <span className="pro-hint">Sert à passer du TTC au HT dans la finance.</span>
                  </label>
                  <label className="pro-field">
                    <span className="pro-label">Validité des devis (jours)</span>
                    <input defaultValue={s.quoteValidityDays} inputMode="numeric" name="quoteValidityDays" />
                  </label>
                  <label className="pro-field">
                    <span className="pro-label">Seuil d'alerte par défaut</span>
                    <input defaultValue={s.defaultMinQty ?? ""} inputMode="numeric" name="defaultMinQty" placeholder="Ex. 1" />
                  </label>
                </div>
              </section>
              <section className="pro-panel">
                <h2 className="pro-h2">Automatisations</h2>
                <label className="pro-check">
                  <input defaultChecked={s.autoLowStock} name="autoLowStock" type="checkbox" />
                  <span>Alerte quand un article passe sous son seuil ou en rupture</span>
                </label>
                <label className="pro-check" style={{ marginTop: "0.75rem" }}>
                  <input defaultChecked={s.autoFollowUpDays != null} name="autoFollow" type="checkbox" />
                  <span>
                    Rappel pour relancer un devis sans réponse après{" "}
                    <input className="ax-num" defaultValue={s.autoFollowUpDays ?? 7} inputMode="numeric" name="autoFollowUpDays" /> jours
                  </span>
                </label>
                <p className="pro-small pro-muted" style={{ marginTop: "0.75rem" }}>
                  Les relances CRM du jour sont aussi envoyées chaque matin à la personne qui suit le contact.
                  {d.status.cronLast ? ` Dernier passage : ${d.status.cronLast}.` : ""}
                </p>
              </section>
              {edit ? (
                <div className="pro-form-actions">
                  <button className="pro-btn" disabled={busy} type="submit">
                    Enregistrer les paramètres
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </fieldset>
      </form>

      <div className="pro-grid-2">
        <section className="pro-panel">
          <h2 className="pro-h2">État du système</h2>
          <ul className="pro-list">
            <Status hint="Turso, sur Vercel" label="Base de données" ok={d.status.database} />
            <Status hint="Photos, vidéos et documents (Vercel Blob)" label="Stockage des fichiers" ok={d.status.storage} />
            <Status hint="Chaque matin : relances et rappels" label="Tâches automatiques" ok={d.status.cron} />
            <Status hint="Clé BREVO_API_KEY (Brevo) : alertes et accusés de réception des demandes du site. Vérifiée en direct auprès de Brevo." label="E-mails automatiques" ok={d.status.mail} />
            <Status hint="Clé ANTHROPIC_API_KEY (Claude), vérifiée en direct" label="Assistant IA" ok={d.status.ai} />
          </ul>
          {d.status.region ? <p className="pro-small pro-muted">Serveur : {d.status.region}</p> : null}
        </section>
        <section className="pro-panel">
          <h2 className="pro-h2">Sauvegarde</h2>
          <p className="pro-muted">
            Téléchargez une copie complète de vos données (ventes, stock, clients, devis, journal…), sans les mots de passe. À garder en lieu sûr, par exemple une fois par mois.
          </p>
          <p className="pro-small pro-muted">
            {d.counts?.sales ?? 0} vente(s) · {d.counts?.stock ?? 0} article(s) en stock · {d.counts?.contacts ?? 0} contact(s) · {d.counts?.media ?? 0} média(s)
          </p>
          {edit ? (
            <button
              className="pro-btn-line"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  const b = await backupFn();
                  const blob = new Blob([JSON.stringify(b, null, 1)], { type: "application/json" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = `glam-sauvegarde-${b.created_at.slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(a.href);
                } finally {
                  setSaving(false);
                }
              }}
              type="button"
            >
              {saving ? "Préparation…" : "Télécharger la sauvegarde"}
            </button>
          ) : null}
        </section>
      </div>
    </>
  );
}
