import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { errorText, Notice, PageHead } from "@/components/glam/pro-ui";
import { ImageField } from "@/components/journal/journal-editor";
import { adminSaveBrandsFn, adminSiteFn } from "@/lib/site/site-admin.functions";

export const Route = createFileRoute("/pro/_espace/admin/marques")({
  loader: () => adminSiteFn(),
  head: () => ({ meta: [{ title: "Marques · Administration | GLAM lighting" }] }),
  component: Brands,
});

function Brands() {
  const d = Route.useLoaderData();
  const router = useRouter();
  const [list, setList] = useState(d.brands);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const up = (i: number, k: keyof (typeof list)[number], v: string) => {
    setList((x) => x.map((b, z) => (z === i ? { ...b, [k]: v } : b)));
    setDirty(true);
  };
  const move = (i: number, dir: number) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    setList((x) => {
      const n = [...x];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
    setDirty(true);
  };

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await adminSaveBrandsFn({
        data: list.map((b, i) => ({
          card: b.card,
          credit: b.credit,
          hero: b.hero,
          heroAlt: b.heroAlt,
          intro: b.intro,
          origin: b.origin,
          position: i,
          pricing: b.pricing,
          slug: b.slug,
        })),
      });
      setDirty(false);
      setMsg({ text: "Marques enregistrées. Le site est à jour.", tone: "ok" });
      await router.invalidate();
    } catch (e) {
      setMsg({ text: errorText(e), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead kicker="Site" lead="Présentation, photos et ordre d'affichage des marques, sur l'accueil et sur leur page." title="Marques" />
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <section className="pro-panel">
        {list.map((b, i) => (
          <div className="sx-brand" key={b.slug}>
            <div>
              <img alt="" className="sx-brand-card" src={b.card} />
              <div className="jx-row" style={{ marginTop: "0.5rem" }}>
                <button aria-label="Monter" className="sx-mini" onClick={() => move(i, -1)} type="button">
                  ↑
                </button>
                <button aria-label="Descendre" className="sx-mini" onClick={() => move(i, 1)} type="button">
                  ↓
                </button>
                <a className="pro-link" href={`/marques/${b.slug}`} rel="noreferrer" target="_blank">
                  Voir
                </a>
              </div>
            </div>
            <div className="pro-form">
              <p className="jx-title pro-field-wide">{b.name}</p>
              <label className="pro-field">
                <span className="pro-label">Origine</span>
                <input onChange={(e) => up(i, "origin", e.target.value)} value={b.origin} />
              </label>
              <label className="pro-field">
                <span className="pro-label">Mention de prix</span>
                <input onChange={(e) => up(i, "pricing", e.target.value)} placeholder="Tarifs sur demande" value={b.pricing} />
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Présentation</span>
                <textarea onChange={(e) => up(i, "intro", e.target.value)} rows={3} value={b.intro} />
              </label>
              <div className="pro-field pro-field-wide">
                <ImageField label="Photo de la carte (accueil)" onChange={(im) => up(i, "card", im.src)} value={{ src: b.card }} withText={false} />
              </div>
              <div className="pro-field pro-field-wide">
                <ImageField label="Grande photo de la page marque (facultatif)" onChange={(im) => up(i, "hero", im.src)} value={{ src: b.hero }} withText={false} />
              </div>
              <label className="pro-field">
                <span className="pro-label">Description de la grande photo</span>
                <input onChange={(e) => up(i, "heroAlt", e.target.value)} value={b.heroAlt} />
              </label>
              <label className="pro-field">
                <span className="pro-label">Crédit photo</span>
                <input onChange={(e) => up(i, "credit", e.target.value)} value={b.credit} />
              </label>
            </div>
          </div>
        ))}
      </section>
      <div className="jx-sticky-save">
        <span className="pro-hint">{dirty ? "Modifications non enregistrées" : "Tout est enregistré"}</span>
        <button className="pro-btn" disabled={busy || !dirty} onClick={save} type="button">
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
    </>
  );
}
