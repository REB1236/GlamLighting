import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Bars, Kpi, mad, Options, ReadOnlyNote } from "@/components/glam/admin-ui";
import { Badge, Empty, fmtDate, formValues, Notice, numOrNull, PageHead, useAction } from "@/components/glam/pro-ui";
import { campaignsFn, saveCampaignFn } from "@/lib/admin/marketing.functions";
import { CAMPAIGN_CHANNELS, CAMPAIGN_STATUS, CONTACT_SOURCES } from "@/lib/admin/options";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/marketing")({
  loader: () => campaignsFn(),
  head: () => ({ meta: [{ title: "Campagnes · Marketing | GLAM lighting" }] }),
  component: Marketing,
});

type C = Awaited<ReturnType<typeof campaignsFn>>["rows"][number];

function CampaignForm({ c, onDone }: { c?: C; onDone: () => void }) {
  const { act, busy, error } = useAction();
  return (
    <form
      className="pro-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        const r = await act(() =>
          saveCampaignFn({
            data: {
              budget: numOrNull(v.budget),
              channel: v.channel as keyof typeof CAMPAIGN_CHANNELS,
              ends_at: v.ends_at || null,
              goal: v.goal,
              id: c?.id ?? 0,
              name: v.name ?? "",
              notes: v.notes,
              spent: numOrNull(v.spent),
              starts_at: v.starts_at || null,
              status: v.status as keyof typeof CAMPAIGN_STATUS,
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
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Nom</span>
        <input defaultValue={c?.name} name="name" placeholder="Ex. Soirée lancement Slamp, décembre" required />
      </label>
      <label className="pro-field">
        <span className="pro-label">Canal</span>
        <select defaultValue={c?.channel ?? "instagram"} name="channel">
          <Options options={CAMPAIGN_CHANNELS} />
        </select>
      </label>
      <label className="pro-field">
        <span className="pro-label">Statut</span>
        <select defaultValue={c?.status ?? "prevue"} name="status">
          <Options options={CAMPAIGN_STATUS} />
        </select>
      </label>
      <label className="pro-field">
        <span className="pro-label">Début</span>
        <input defaultValue={c?.starts_at ?? ""} name="starts_at" type="date" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Fin</span>
        <input defaultValue={c?.ends_at ?? ""} name="ends_at" type="date" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Budget prévu (MAD)</span>
        <input defaultValue={c?.budget ?? ""} inputMode="decimal" name="budget" />
      </label>
      <label className="pro-field">
        <span className="pro-label">Dépensé (MAD)</span>
        <input defaultValue={c?.spent ?? ""} inputMode="decimal" name="spent" />
      </label>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Objectif</span>
        <input defaultValue={c?.goal ?? ""} name="goal" placeholder="Ex. 30 architectes au showroom" />
      </label>
      <label className="pro-field pro-field-wide">
        <span className="pro-label">Notes</span>
        <textarea defaultValue={c?.notes ?? ""} name="notes" rows={2} />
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

function Marketing() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "marketing", "edit");
  const [open, setOpen] = useState<number | "new" | null>(null);
  const totalContacts = d.sources.reduce((a, s) => a + s.n, 0);
  return (
    <>
      <PageHead kicker="Marketing & SEO" lead="Suivez vos actions : rattachez les contacts du CRM à une campagne pour voir combien de clients et de ventes elle a apportés." title="Campagnes">
        {edit ? (
          <button className="pro-btn" onClick={() => setOpen("new")} type="button">
            Nouvelle campagne
          </button>
        ) : null}
      </PageHead>
      <ReadOnlyNote show={!edit} />
      <div className="ax-kpis">
        <Kpi label="Contacts dans le CRM" to="/pro/admin/crm" value={totalContacts} />
        {d.newsletter != null ? <Kpi label="Abonnés à la newsletter" to="/pro/admin/journal-audience" value={d.newsletter} /> : null}
        <Kpi label="Campagnes en cours" value={d.rows.filter((r) => r.status === "en_cours").length} />
      </div>
      {open === "new" ? (
        <section className="pro-panel">
          <h2 className="pro-h2">Nouvelle campagne</h2>
          <CampaignForm onDone={() => setOpen(null)} />
        </section>
      ) : null}
      <div className="pro-grid-2">
        <div>
          {d.rows.length ? (
            d.rows.map((c) => (
              <section className="pro-panel" key={c.id}>
                {open === c.id ? (
                  <CampaignForm c={c} onDone={() => setOpen(null)} />
                ) : (
                  <>
                    <div className="pro-panel-head">
                      <span className="pro-list-main">
                        <span className="pro-list-title" style={{ fontFamily: "var(--g-serif)", fontSize: "1.3rem" }}>
                          {c.name}
                        </span>
                        <span className="pro-list-meta">
                          {CAMPAIGN_CHANNELS[c.channel as keyof typeof CAMPAIGN_CHANNELS] ?? c.channel}
                          {c.starts_at ? ` · du ${fmtDate(c.starts_at)}` : ""}
                          {c.ends_at ? ` au ${fmtDate(c.ends_at)}` : ""}
                        </span>
                        {c.goal ? <span className="pro-list-meta">Objectif : {c.goal}</span> : null}
                      </span>
                      <span className="pro-head-actions">
                        <Badge label={CAMPAIGN_STATUS[c.status as keyof typeof CAMPAIGN_STATUS] ?? c.status} status={c.status === "en_cours" ? "en_cours" : c.status === "terminee" ? "livree" : "envoyee"} />
                        {edit ? (
                          <button className="pro-btn-line" onClick={() => setOpen(c.id)} type="button">
                            Modifier
                          </button>
                        ) : null}
                      </span>
                    </div>
                    <div className="ax-mini">
                      <span>
                        <strong>{c.contacts}</strong> contact(s)
                      </span>
                      <span>
                        <strong>{c.clients}</strong> client(s)
                      </span>
                      <span>
                        <strong>{mad(c.sales ?? 0)}</strong> de ventes
                      </span>
                      {c.spent ?? c.budget ? (
                        <span>
                          <strong>{mad(c.spent ?? c.budget)}</strong> {c.spent != null ? "dépensés" : "de budget"}
                        </span>
                      ) : null}
                    </div>
                  </>
                )}
              </section>
            ))
          ) : open !== "new" ? (
            <Empty title="Aucune campagne">Créez une campagne (Instagram, soirée showroom, salon…) puis choisissez-la dans la fiche des contacts qu'elle a amenés.</Empty>
          ) : null}
        </div>
        <section className="pro-panel">
          <h2 className="pro-h2">D'où viennent vos contacts</h2>
          <Bars
            data={d.sources.map((s) => ({
              label: s.source ? (CONTACT_SOURCES[s.source as keyof typeof CONTACT_SOURCES] ?? s.source) : "Non renseigné",
              note: `${s.clients} client(s)`,
              value: s.n,
            }))}
            format={(n) => `${n}`}
          />
        </section>
      </div>
    </>
  );
}
