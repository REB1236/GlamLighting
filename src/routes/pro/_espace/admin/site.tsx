import { createFileRoute, useRouter } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";

import { errorText, Notice, PageHead } from "@/components/glam/pro-ui";
import { ImageField, ProductPicker, type ProductLite } from "@/components/journal/journal-editor";
import type { HomeContent } from "@/lib/site/content";
import { adminResetHomeFn, adminSaveHomeFn, adminSiteFn } from "@/lib/site/site-admin.functions";

export const Route = createFileRoute("/pro/_espace/admin/site")({
  loader: () => adminSiteFn(),
  head: () => ({ meta: [{ title: "Page d'accueil · Administration | GLAM lighting" }] }),
  component: HomeEditor,
});

function Text({ label, value, onChange, hint, rows }: { label: string; value: string; onChange: (v: string) => void; hint?: string; rows?: number }) {
  return (
    <label className="pro-field pro-field-wide">
      <span className="pro-label">{label}</span>
      {rows ? <textarea onChange={(e) => onChange(e.target.value)} rows={rows} value={value} /> : <input onChange={(e) => onChange(e.target.value)} value={value} />}
      {hint ? <span className="pro-hint">{hint}</span> : null}
    </label>
  );
}

function Section({ title, hint, children, anchor }: { title: string; hint?: string; children: ReactNode; anchor: string }) {
  return (
    <section className="pro-panel" id={anchor}>
      <h2 className="pro-h2">{title}</h2>
      {hint ? (
        <p className="pro-hint" style={{ marginBottom: "1rem" }}>
          {hint}
        </p>
      ) : null}
      <div className="pro-form">{children}</div>
    </section>
  );
}

function HomeEditor() {
  const d = Route.useLoaderData();
  const router = useRouter();
  const [c, setC] = useState<HomeContent>(d.home);
  const [known, setKnown] = useState<Record<number, ProductLite | null>>(d.products as Record<number, ProductLite | null>);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const up = <K extends keyof HomeContent>(k: K, v: HomeContent[K]) => {
    setC((x) => ({ ...x, [k]: v }));
    setDirty(true);
  };
  const scene = (i: number, k: keyof HomeContent["scenes"][number], v: string) =>
    up(
      "scenes",
      c.scenes.map((s, z) => (z === i ? { ...s, [k]: v } : s)),
    );

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await adminSaveHomeFn({ data: c });
      setDirty(false);
      setMsg({ text: "Page d'accueil enregistrée. Le site est à jour.", tone: "ok" });
      await router.invalidate();
    } catch (e) {
      setMsg({ text: errorText(e), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  const SCENE_NAMES = ["Ouverture", "Marques", "Matières", "Service"];

  return (
    <>
      <PageHead kicker="Site" lead="Modifiez les textes, les photos et la vitrine de la page d'accueil. Rien n'est publié avant d'avoir cliqué sur « Enregistrer »." title="Page d'accueil">
        <a className="pro-btn-line" href="/" rel="noreferrer" target="_blank">
          Voir le site
        </a>
      </PageHead>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <nav aria-label="Sections" className="pro-chips" style={{ marginBottom: "1.5rem" }}>
        {[
          ["#ouverture", "Ouverture"],
          ["#vitrine", "Produits en vitrine"],
          ["#journal", "Journal"],
          ["#marques", "Marques"],
          ["#services", "Services"],
          ["#pros", "Professionnels"],
          ["#showroom", "Showroom et contact"],
        ].map(([h, l]) => (
          <a href={h} key={h}>
            {l}
          </a>
        ))}
      </nav>

      <div style={{ display: "grid", gap: "1.5rem" }}>
        <section className="pro-panel" id="ouverture">
          <h2 className="pro-h2">Ouverture animée</h2>
          <p className="pro-hint" style={{ marginBottom: "1rem" }}>
            Les quatre écrans qui défilent sur le film en haut de la page. Le film lui-même ne change pas.
          </p>
          {c.scenes.map((s, i) => (
            <div className="sx-scene" key={i}>
              <p className="pro-label" style={{ marginBottom: "0.75rem" }}>
                Écran {i + 1} · {SCENE_NAMES[i]}
              </p>
              <div className="pro-form">
                <label className="pro-field">
                  <span className="pro-label">Petit titre au-dessus</span>
                  <input onChange={(e) => scene(i, "kicker", e.target.value)} value={s.kicker} />
                </label>
                <label className="pro-field">
                  <span className="pro-label">Nom dans la navigation</span>
                  <input onChange={(e) => scene(i, "label", e.target.value)} value={s.label} />
                </label>
                <Text label="Titre" onChange={(v) => scene(i, "title", v)} value={s.title} />
                <Text label="Texte" onChange={(v) => scene(i, "body", v)} rows={3} value={s.body} />
                <label className="pro-field">
                  <span className="pro-label">Bouton : texte (facultatif)</span>
                  <input onChange={(e) => scene(i, "ctaLabel", e.target.value)} value={s.ctaLabel} />
                </label>
                <label className="pro-field">
                  <span className="pro-label">Bouton : lien</span>
                  <input onChange={(e) => scene(i, "ctaHref", e.target.value)} placeholder="/marques/slamp ou #marques" value={s.ctaHref} />
                </label>
                <Text hint="Séparés par des virgules." label="Étiquettes (facultatif)" onChange={(v) => scene(i, "tags", v)} value={s.tags} />
              </div>
            </div>
          ))}
        </section>

        <Section anchor="vitrine" hint="Les produits affichés dans « Notre sélection », dans l'ordre choisi." title="Produits en vitrine">
          <Text label="Titre de la section" onChange={(v) => up("selectionTitle", v)} value={c.selectionTitle} />
          <div className="pro-field pro-field-wide">
            <ProductPicker
              ids={c.selectionIds}
              known={known}
              onChange={(ids, add) => {
                if (add) setKnown((k) => ({ ...k, [add.id]: add }));
                up("selectionIds", ids);
              }}
            />
          </div>
        </Section>

        <Section anchor="journal" hint="Jusqu'à trois articles du journal sur l'accueil. Sans choix, les trois derniers articles s'affichent." title="Inspiration & Journal">
          <label className="pro-check pro-field-wide">
            <input checked={c.journalShow} onChange={(e) => up("journalShow", e.target.checked)} type="checkbox" />
            <span>Afficher cette section</span>
          </label>
          <Text label="Titre de la section" onChange={(v) => up("journalTitle", v)} value={c.journalTitle} />
          {[0, 1, 2].map((i) => (
            <label className="pro-field" key={i}>
              <span className="pro-label">Article {i + 1}</span>
              <select
                onChange={(e) => {
                  const ids = [...c.journalIds];
                  if (e.target.value) ids[i] = Number(e.target.value);
                  else ids.splice(i, 1);
                  up("journalIds", ids.filter((x, k, a) => x && a.indexOf(x) === k).slice(0, 3));
                }}
                value={c.journalIds[i] ?? ""}
              >
                <option value="">{i === 0 ? "Automatique (derniers articles)" : "Aucun"}</option>
                {d.articles.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} · {a.category}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </Section>

        <Section anchor="marques" hint="Le texte, la photo et l'ordre de chaque marque se règlent dans Administration › Marques." title="Section des marques">
          <label className="pro-field">
            <span className="pro-label">Petit titre</span>
            <input onChange={(e) => up("brandsEyebrow", e.target.value)} value={c.brandsEyebrow} />
          </label>
          <label className="pro-field">
            <span className="pro-label">Titre</span>
            <input onChange={(e) => up("brandsTitle", e.target.value)} value={c.brandsTitle} />
          </label>
        </Section>

        <Section anchor="services" title="Services">
          <Text label="Titre de la section" onChange={(v) => up("servicesTitle", v)} value={c.servicesTitle} />
          {c.services.map((s, i) => (
            <div className="sx-scene pro-field-wide" key={i}>
              <div className="pro-form">
                <label className="pro-field">
                  <span className="pro-label">Service {i + 1}</span>
                  <input onChange={(e) => up("services", c.services.map((x, z) => (z === i ? { ...x, title: e.target.value } : x)))} value={s.title} />
                </label>
                <div className="pro-field" style={{ alignSelf: "end" }}>
                  {c.services.length > 1 ? (
                    <button className="pro-link pro-link-danger" onClick={() => up("services", c.services.filter((_, z) => z !== i))} type="button">
                      Retirer ce service
                    </button>
                  ) : null}
                </div>
                <Text label="Texte" onChange={(v) => up("services", c.services.map((x, z) => (z === i ? { ...x, text: v } : x)))} rows={2} value={s.text} />
              </div>
            </div>
          ))}
          {c.services.length < 8 ? (
            <div className="pro-field-wide">
              <button className="pro-btn-line" onClick={() => up("services", [...c.services, { text: "", title: "" }])} type="button">
                Ajouter un service
              </button>
            </div>
          ) : null}
        </Section>

        <Section anchor="pros" title="Bloc professionnels">
          <Text label="Petit titre" onChange={(v) => up("prosEyebrow", v)} value={c.prosEyebrow} />
          <Text label="Titre" onChange={(v) => up("prosTitle", v)} value={c.prosTitle} />
          <Text label="Texte" onChange={(v) => up("prosText", v)} rows={3} value={c.prosText} />
          <div className="pro-field pro-field-wide">
            <ImageField label="Photo de fond" onChange={(im) => up("prosImage", im.src)} value={{ src: c.prosImage }} withText={false} />
          </div>
          <label className="pro-field">
            <span className="pro-label">Description de la photo</span>
            <input onChange={(e) => up("prosImageAlt", e.target.value)} value={c.prosImageAlt} />
          </label>
          <label className="pro-field">
            <span className="pro-label">Crédit photo</span>
            <input onChange={(e) => up("prosCredit", e.target.value)} value={c.prosCredit} />
          </label>
        </Section>

        <Section anchor="showroom" title="Showroom et contact">
          <label className="pro-field">
            <span className="pro-label">Petit titre</span>
            <input onChange={(e) => up("showroomEyebrow", e.target.value)} value={c.showroomEyebrow} />
          </label>
          <label className="pro-field">
            <span className="pro-label">Titre</span>
            <input onChange={(e) => up("showroomTitle", e.target.value)} value={c.showroomTitle} />
          </label>
          <Text hint="Une ligne par ligne d'adresse." label="Adresse" onChange={(v) => up("address", v)} rows={3} value={c.address} />
          <Text label="Horaires" onChange={(v) => up("hours", v)} value={c.hours} />
          <label className="pro-field">
            <span className="pro-label">Téléphone</span>
            <input onChange={(e) => up("phone", e.target.value)} value={c.phone} />
          </label>
          <label className="pro-field">
            <span className="pro-label">WhatsApp du showroom</span>
            <input inputMode="tel" onChange={(e) => up("whatsapp", e.target.value)} placeholder="Ex. 06 12 34 56 78" value={c.whatsapp} />
            <span className="pro-hint">Affiche le bouton WhatsApp sur tout le site. Laisser vide pour le masquer.</span>
          </label>
          <label className="pro-field">
            <span className="pro-label">E-mail</span>
            <input onChange={(e) => up("email", e.target.value)} type="email" value={c.email} />
          </label>
          <Text label="Lien de l'itinéraire (Google Maps)" onChange={(v) => up("mapsUrl", v)} value={c.mapsUrl} />
        </Section>

        <button
          className="pro-link"
          onClick={async () => {
            if (!window.confirm("Revenir aux textes et photos d'origine de la page d'accueil ?")) return;
            await adminResetHomeFn();
            window.location.reload();
          }}
          style={{ justifySelf: "start" }}
          type="button"
        >
          Revenir à la page d'accueil d'origine
        </button>
      </div>

      <div className="jx-sticky-save">
        <span className="pro-hint">{dirty ? "Modifications non enregistrées" : "Tout est enregistré"}</span>
        <button className="pro-btn" disabled={busy || !dirty} onClick={save} type="button">
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
    </>
  );
}
