import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { errorText, Notice, PageHead } from "@/components/glam/pro-ui";
import { uploadProductPhoto } from "@/components/site/photo-tools";
import type { GlamImage } from "@/glam-catalog";
import {
  adminProductDeleteFn,
  adminProductFn,
  adminProductResetFn,
  adminProductSaveFn,
} from "@/lib/site/site-admin.functions";

export const Route = createFileRoute("/pro/_espace/admin/produits/$id")({
  loader: ({ params }) => adminProductFn({ data: { id: params.id === "nouveau" ? 0 : Number(params.id) } }),
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.product?.name ?? "Nouveau produit"} · Produits | GLAM lighting` }] }),
  component: ProductEditor,
});

type Photo = GlamImage & { origin: number };

function ProductEditor() {
  const d = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const p = d.product;
  const [f, setF] = useState(() => ({
    brandSlug: p?.brandSlug ?? d.brands[0]?.slug ?? "",
    collection: p?.collection ?? "",
    desc: (p?.desc ?? []).join("\n\n"),
    fichePdf: p?.fiche?.pdf ?? "",
    finish: p?.finish ?? "",
    hidden: d.hidden,
    name: p?.name ?? "",
    price: d.price != null ? String(d.price) : "",
    ref: p?.ref ?? "",
    specs: (p?.specs ?? []) as [string, string][],
    stock: p?.stock != null ? String(p.stock) : "",
    type: p?.type ?? "",
  }));
  const [photos, setPhotos] = useState<Photo[]>(() => (p?.images ?? []).map((im, i) => ({ ...im, origin: i })));
  const [card, setCard] = useState(p?.cardImg ?? 0);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(0);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const up = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setDirty(true);
  };
  const setPhotosD = (fn: (x: Photo[]) => Photo[]) => {
    setPhotos(fn);
    setDirty(true);
  };

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setMsg(null);
    setSending(files.length);
    for (const file of Array.from(files)) {
      try {
        const im = await uploadProductPhoto(file);
        setPhotosD((x) => [...x, { ...im, origin: -1 }]);
      } catch (e) {
        setMsg({ text: `${file.name} : ${errorText(e)}`, tone: "error" });
      }
      setSending((n) => n - 1);
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  function move(i: number, dir: number) {
    const j = i + dir;
    if (j < 0 || j >= photos.length) return;
    setPhotosD((x) => {
      const n = [...x];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
    if (card === i) setCard(j);
    else if (card === j) setCard(i);
  }

  function remove(i: number) {
    if (!window.confirm("Retirer cette photo du produit ?")) return;
    setPhotosD((x) => x.filter((_, k) => k !== i));
    if (card === i) setCard(0);
    else if (card > i) setCard(card - 1);
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const price = f.price.trim() ? Number(f.price.replace(/\s/g, "").replace(",", ".")) : null;
      if (price != null && !Number.isFinite(price)) throw new Error("Le prix doit être un nombre, par exemple 1290 ou 1290,50.");
      const stock = f.stock.trim() ? Number.parseInt(f.stock, 10) : null;
      const r = await adminProductSaveFn({
        data: {
          brandSlug: f.brandSlug,
          cardImg: card,
          collection: f.collection.trim() || null,
          desc: f.desc
            .split(/\n\s*\n/)
            .map((x) => x.trim())
            .filter(Boolean),
          fichePdf: f.fichePdf.trim() || null,
          finish: f.finish.trim() || null,
          hidden: f.hidden,
          id: p ? p.id : 0,
          imageOrigin: photos.map((x) => x.origin),
          images: photos.map(({ origin: _o, ...im }) => im),
          name: f.name,
          price,
          ref: f.ref,
          specs: f.specs,
          stock: Number.isFinite(stock) ? stock : null,
          type: f.type,
        },
      });
      setDirty(false);
      if (!p) {
        await navigate({ params: { id: String(r.id) }, to: "/pro/admin/produits/$id" });
        return;
      }
      setMsg({ text: "Produit enregistré. Le site est à jour.", tone: "ok" });
      await router.invalidate();
    } catch (e) {
      setMsg({ text: errorText(e), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead kicker="Produits" title={f.name || "Nouveau produit"}>
        <a className="pro-btn-line" href="/pro/admin/produits">
          Retour à la liste
        </a>
        {p ? (
          <a className="pro-btn-line" href={`/produit/${p.slug}`} rel="noreferrer" target="_blank">
            Voir sur le site
          </a>
        ) : null}
      </PageHead>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}

      <div className="jx-editor">
        <div>
          <section className="pro-panel">
            <h2 className="pro-h2">Photos</h2>
            <p className="pro-hint" style={{ marginBottom: "1rem" }}>
              Glissez vos photos ou cliquez sur « Ajouter des photos ». Elles sont redimensionnées automatiquement. La photo marquée « Vignette » s'affiche dans les listes ; de préférence une photo sur fond blanc.
            </p>
            <div className="sx-photos">
              {photos.map((im, i) => (
                <figure className={`sx-photo${card === i ? " sx-photo-card" : ""}`} key={`${im.src}-${i}`}>
                  <img alt="" src={im.s || im.src} />
                  <figcaption>
                    <div className="jx-row">
                      <button aria-label="Déplacer à gauche" className="sx-mini" onClick={() => move(i, -1)} type="button">
                        ←
                      </button>
                      <button aria-label="Déplacer à droite" className="sx-mini" onClick={() => move(i, 1)} type="button">
                        →
                      </button>
                      <button aria-label="Retirer" className="sx-mini" onClick={() => remove(i)} type="button">
                        ✕
                      </button>
                    </div>
                    <button className={card === i ? "sx-card-on" : "sx-card-off"} onClick={() => (setCard(i), setDirty(true))} type="button">
                      {card === i ? "Vignette" : "Choisir comme vignette"}
                    </button>
                    <select
                      aria-label="Type de photo"
                      onChange={(e) => setPhotosD((x) => x.map((y, k) => (k === i ? { ...y, bg: e.target.value as "pack" } : y)))}
                      value={im.bg}
                    >
                      <option value="pack">Fond blanc</option>
                      <option value="cover">Photo d'ambiance</option>
                      <option value="dark">Fond sombre</option>
                    </select>
                  </figcaption>
                </figure>
              ))}
              <label
                className="sx-drop"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void addFiles(e.dataTransfer.files);
                }}
              >
                <input accept="image/jpeg,image/png,image/webp" hidden multiple onChange={(e) => void addFiles(e.target.files)} ref={fileRef} type="file" />
                <span>{sending ? `Envoi de ${sending} photo${sending > 1 ? "s" : ""}…` : "+ Ajouter des photos"}</span>
              </label>
            </div>
          </section>

          <section className="pro-panel">
            <h2 className="pro-h2">Fiche</h2>
            <div className="pro-form">
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Nom du produit</span>
                <input className="jx-big" onChange={(e) => up("name", e.target.value)} value={f.name} />
              </label>
              <label className="pro-field">
                <span className="pro-label">Marque</span>
                <select onChange={(e) => up("brandSlug", e.target.value)} value={f.brandSlug}>
                  {d.brands.map((b) => (
                    <option key={b.slug} value={b.slug}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pro-field">
                <span className="pro-label">Type de luminaire</span>
                <input list="sx-types" onChange={(e) => up("type", e.target.value)} placeholder="Suspension, Applique…" value={f.type} />
                <datalist id="sx-types">
                  {d.types.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </label>
              <label className="pro-field">
                <span className="pro-label">Collection (facultatif)</span>
                <input list="sx-cols" onChange={(e) => up("collection", e.target.value)} value={f.collection} />
                <datalist id="sx-cols">
                  {d.collections.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </label>
              <label className="pro-field">
                <span className="pro-label">Référence</span>
                <input onChange={(e) => up("ref", e.target.value)} value={f.ref} />
              </label>
              <label className="pro-field">
                <span className="pro-label">Finition (facultatif)</span>
                <input onChange={(e) => up("finish", e.target.value)} placeholder="Ex. Noir mat, laiton" value={f.finish} />
              </label>
              <label className="pro-field">
                <span className="pro-label">Lien de la fiche technique PDF (facultatif)</span>
                <input onChange={(e) => up("fichePdf", e.target.value)} placeholder="https://…" value={f.fichePdf} />
              </label>
              <label className="pro-field pro-field-wide">
                <span className="pro-label">Description</span>
                <textarea onChange={(e) => up("desc", e.target.value)} rows={8} value={f.desc} />
                <span className="pro-hint">Laissez une ligne vide entre deux paragraphes.</span>
              </label>
            </div>
          </section>

          <section className="pro-panel">
            <h2 className="pro-h2">Caractéristiques</h2>
            <div className="sx-specs">
              {f.specs.map(([k, v], i) => (
                <div className="sx-spec" key={i}>
                  <input aria-label="Caractéristique" onChange={(e) => up("specs", f.specs.map((s, z) => (z === i ? [e.target.value, s[1]] : s)))} placeholder="Ex. Dimensions" value={k} />
                  <input aria-label="Valeur" onChange={(e) => up("specs", f.specs.map((s, z) => (z === i ? [s[0], e.target.value] : s)))} placeholder="Ex. Ø 40 cm, H 60 cm" value={v} />
                  <button aria-label="Supprimer la ligne" className="sx-mini" onClick={() => up("specs", f.specs.filter((_, z) => z !== i))} type="button">
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <button className="pro-btn-line" onClick={() => up("specs", [...f.specs, ["", ""]])} style={{ marginTop: "0.75rem" }} type="button">
              Ajouter une ligne
            </button>
          </section>
        </div>

        <aside className="jx-side">
          <section className="pro-panel">
            <h2 className="pro-h2">Prix et stock</h2>
            <div style={{ display: "grid", gap: "1rem" }}>
              <label className="pro-field">
                <span className="pro-label">Prix public (MAD TTC)</span>
                <input inputMode="decimal" onChange={(e) => up("price", e.target.value)} placeholder="Vide = « Tarifs sur demande »" value={f.price} />
              </label>
              <label className="pro-field">
                <span className="pro-label">Stock au magasin</span>
                <input inputMode="numeric" min={0} onChange={(e) => up("stock", e.target.value)} type="number" value={f.stock} />
              </label>
              <label className="pro-check">
                <input checked={!f.hidden} onChange={(e) => up("hidden", !e.target.checked)} type="checkbox" />
                <span>Visible sur le site</span>
              </label>
              <button className="pro-btn" disabled={busy || sending > 0} onClick={save} type="button">
                {busy ? "Enregistrement…" : p ? "Enregistrer" : "Créer le produit"}
              </button>
            </div>
          </section>
          {p && d.isBase && d.edited ? (
            <button
              className="pro-link"
              onClick={async () => {
                if (!window.confirm("Annuler toutes vos modifications et revenir à la fiche d'origine ?")) return;
                await adminProductResetFn({ data: { id: p.id } });
                window.location.reload();
              }}
              type="button"
            >
              Revenir à la fiche d'origine
            </button>
          ) : null}
          {p && !d.isBase ? (
            <button
              className="pro-link pro-link-danger"
              onClick={async () => {
                if (!window.confirm("Supprimer définitivement ce produit ?")) return;
                await adminProductDeleteFn({ data: { id: p.id } });
                await navigate({ to: "/pro/admin/produits" });
              }}
              type="button"
            >
              Supprimer ce produit
            </button>
          ) : null}
        </aside>
      </div>
      {dirty ? (
        <div className="jx-sticky-save">
          <span className="pro-hint">Modifications non enregistrées</span>
          <button className="pro-btn" disabled={busy || sending > 0} onClick={save} type="button">
            Enregistrer
          </button>
        </div>
      ) : null}
    </>
  );
}
