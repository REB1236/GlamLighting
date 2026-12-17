import { useEffect, useRef, useState } from "react";

import { Dialog, errorText } from "@/components/glam/pro-ui";
import { adminJournalMediaFn, adminJournalProductSearchFn } from "@/lib/journal/journal-admin.functions";
import { JOURNAL_LIBRARY } from "@/lib/journal/library";
import { type JBlock, type JImage, smallOf } from "@/lib/journal/types";
import { uploadMediaFile } from "@/components/glam/uploads";

export interface ProductLite {
  id: number;
  name: string;
  brand: string;
  img: string | null;
  ref: string;
  slug: string;
}

/** Sends a photo or video to the site storage and returns its public address. */
export async function uploadMedia(file: File): Promise<string> {
  return (await uploadMediaFile(file)).url;
}

function readSize(file: File): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    if (!file.type.startsWith("image/")) return resolve(null);
    const u = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      resolve({ h: im.naturalHeight, w: im.naturalWidth });
      URL.revokeObjectURL(u);
    };
    im.onerror = () => resolve(null);
    im.src = u;
  });
}

/* ---------- image library dialog ---------- */

function Library({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (img: JImage) => void }) {
  const [media, setMedia] = useState<{ id: number; filename: string; mime: string | null }[] | null>(null);
  useEffect(() => {
    if (open && !media) void adminJournalMediaFn().then(setMedia).catch(() => setMedia([]));
  }, [open, media]);
  return (
    <Dialog onClose={onClose} open={open} title="Bibliothèque d'images">
      {media?.length ? (
        <>
          <p className="pro-label">Vos envois</p>
          <div className="jx-lib" style={{ marginBottom: "1.25rem" }}>
            {media
              .filter((m) => (m.mime ?? "").startsWith("image/") || /\.(jpe?g|png|webp|avif)$/i.test(m.filename))
              .map((m) => (
                <button key={m.id} onClick={() => onPick({ src: `/journal/media/${m.id}` })} type="button">
                  <img alt="" loading="lazy" src={`/journal/media/${m.id}`} />
                  <span>{m.filename}</span>
                </button>
              ))}
          </div>
        </>
      ) : null}
      <p className="pro-label">Photographies des maisons</p>
      <div className="jx-lib">
        {JOURNAL_LIBRARY.map((m) => (
          <button key={m.src} onClick={() => onPick({ h: m.h, s: smallOf(m.src), src: m.src, w: m.w })} type="button">
            <img alt="" loading="lazy" src={smallOf(m.src)} />
            <span>
              {m.brand} · {m.name}
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}

/* ---------- one image field ---------- */

export function ImageField({
  value,
  onChange,
  label = "Image",
  withText = true,
  accept = "image/jpeg,image/png,image/webp,image/avif",
}: {
  value: JImage;
  onChange: (v: JImage) => void;
  label?: string;
  withText?: boolean;
  accept?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [lib, setLib] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  async function onFile(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    setErr(null);
    try {
      const [url, size] = await Promise.all([uploadMedia(f), readSize(f)]);
      onChange({ ...value, h: size?.h, s: undefined, src: url, w: size?.w });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  return (
    <div className="jx-img">
      <div className="jx-img-prev">{value.src ? <img alt="" src={smallOf(value.src)} /> : null}</div>
      <div style={{ display: "grid", gap: "0.5rem" }}>
        <span className="pro-label">{label}</span>
        <div className="jx-row">
          <input
            aria-label={`${label} : adresse`}
            onChange={(e) => onChange({ ...value, h: undefined, s: undefined, src: e.target.value, w: undefined })}
            placeholder="/assets/journal/… ou https://…"
            value={value.src}
          />
          <button className="pro-btn-line" disabled={busy} onClick={() => fileRef.current?.click()} type="button">
            {busy ? "Envoi…" : "Téléverser"}
          </button>
          <button className="pro-btn-line" onClick={() => setLib(true)} type="button">
            Bibliothèque
          </button>
          <input accept={accept} hidden onChange={(e) => onFile(e.target.files?.[0])} ref={fileRef} type="file" />
        </div>
        {withText ? (
          <>
            <input aria-label="Texte alternatif" onChange={(e) => onChange({ ...value, alt: e.target.value })} placeholder="Texte alternatif : ce que montre l'image (référencement, accessibilité)" value={value.alt ?? ""} />
            <input aria-label="Légende" onChange={(e) => onChange({ ...value, caption: e.target.value })} placeholder="Légende et crédit photo" value={value.caption ?? ""} />
          </>
        ) : null}
        {err ? <span className="pro-hint" role="alert">{err}</span> : null}
      </div>
      <Library
        onClose={() => setLib(false)}
        onPick={(im) => {
          onChange({ ...value, ...im });
          setLib(false);
        }}
        open={lib}
      />
    </div>
  );
}

/* ---------- product picker ---------- */

export function ProductPicker({ ids, known, onChange }: { ids: number[]; known: Record<number, ProductLite | null>; onChange: (ids: number[], add?: ProductLite) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<ProductLite[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) {
      setRes([]);
      return;
    }
    const t = setTimeout(() => {
      void adminJournalProductSearchFn({ data: { q } })
        .then((r) => setRes(r as ProductLite[]))
        .catch(() => setRes([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const move = (i: number, d: number) => {
    const n = [...ids];
    const j = i + d;
    if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
  };
  return (
    <div>
      <div className="jx-products">
        {ids.map((pid, i) => {
          const p = known[pid];
          return (
            <div className="jx-product" key={pid}>
              {p?.img ? <img alt="" src={p.img} /> : null}
              <span>
                {p?.name ?? `Produit ${pid}`}
                <small>
                  {p?.brand} {p?.ref ? `· ${p.ref}` : ""}
                </small>
              </span>
              <div className="jx-block-tools">
                <button aria-label="Monter" onClick={() => move(i, -1)} type="button">
                  ↑
                </button>
                <button aria-label="Descendre" onClick={() => move(i, 1)} type="button">
                  ↓
                </button>
                <button aria-label="Retirer" onClick={() => onChange(ids.filter((x) => x !== pid))} type="button">
                  ✕
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <input aria-label="Rechercher un produit" onChange={(e) => setQ(e.target.value)} placeholder="Ajouter un produit : nom, marque ou référence" style={{ marginTop: "0.5rem" }} value={q} />
      {res.length ? (
        <div className="jx-results">
          {res
            .filter((p) => !ids.includes(p.id))
            .map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  onChange([...ids, p.id], p);
                  setQ("");
                }}
                type="button"
              >
                {p.img ? <img alt="" src={p.img} /> : null}
                <span>
                  {p.name} <span className="pro-hint">· {p.brand}</span>
                </span>
              </button>
            ))}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- body blocks ---------- */

const LABELS: Record<JBlock["t"], string> = {
  gallery: "Galerie",
  h2: "Intertitre",
  image: "Photographie",
  p: "Paragraphe",
  products: "Produits (Discover the collection)",
  quote: "Citation",
  video: "Vidéo",
};

function emptyBlock(t: JBlock["t"]): JBlock {
  switch (t) {
    case "p":
      return { t, text: "" };
    case "h2":
      return { t, text: "" };
    case "quote":
      return { cite: "", t, text: "" };
    case "image":
      return { alt: "", caption: "", size: "wide", src: "", t };
    case "gallery":
      return { caption: "", images: [{ src: "" }, { src: "" }], t };
    case "video":
      return { caption: "", t, url: "" };
    case "products":
      return { ids: [], t, title: "" };
  }
}

function VideoField({ b, set }: { b: Extract<JBlock, { t: "video" }>; set: (b: JBlock) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className="jx-row">
        <input onChange={(e) => set({ ...b, url: e.target.value })} placeholder="Lien YouTube ou Vimeo, ou fichier MP4" value={b.url} />
        <button className="pro-btn-line" disabled={busy} onClick={() => ref.current?.click()} type="button">
          {busy ? "Envoi…" : "Téléverser un MP4"}
        </button>
        <input
          accept="video/mp4,video/webm"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            setErr(null);
            try {
              set({ ...b, url: await uploadMedia(f) });
            } catch (x) {
              setErr(errorText(x));
            } finally {
              setBusy(false);
            }
          }}
          ref={ref}
          type="file"
        />
      </div>
      <input onChange={(e) => set({ ...b, caption: e.target.value })} placeholder="Légende et crédit" value={b.caption ?? ""} />
      <span className="pro-hint">Fichiers de 25 Mo maximum. Pour une vidéo plus longue, publiez-la sur YouTube ou Vimeo et collez le lien.</span>
      {err ? <span className="pro-hint" role="alert">{err}</span> : null}
    </>
  );
}

export function BlocksEditor({
  body,
  onChange,
  known,
  onKnown,
}: {
  body: JBlock[];
  onChange: (b: JBlock[]) => void;
  known: Record<number, ProductLite | null>;
  onKnown: (p: ProductLite) => void;
}) {
  const set = (i: number, b: JBlock) => onChange(body.map((x, k) => (k === i ? b : x)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= body.length) return;
    const n = [...body];
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
  };
  const insertAt = (i: number, t: JBlock["t"]) => {
    const n = [...body];
    n.splice(i, 0, emptyBlock(t));
    onChange(n);
  };
  return (
    <div className="jx-blocks">
      {body.map((b, i) => (
        <div className="jx-block" key={i}>
          <div className="jx-block-head">
            <strong>{LABELS[b.t]}</strong>
            <div className="jx-block-tools">
              <button aria-label="Insérer un paragraphe au-dessus" onClick={() => insertAt(i, "p")} title="Insérer un paragraphe au-dessus" type="button">
                +
              </button>
              <button aria-label="Monter" onClick={() => move(i, -1)} type="button">
                ↑
              </button>
              <button aria-label="Descendre" onClick={() => move(i, 1)} type="button">
                ↓
              </button>
              <button aria-label="Supprimer le bloc" onClick={() => window.confirm("Supprimer ce bloc ?") && onChange(body.filter((_, k) => k !== i))} type="button">
                ✕
              </button>
            </div>
          </div>
          <div className="jx-block-body">
            {b.t === "p" ? (
              <>
                <textarea aria-label="Paragraphe" onChange={(e) => set(i, { ...b, text: e.target.value })} value={b.text} />
                <span className="pro-hint">Lien : [texte du lien](/marques/slamp) · Gras : **texte**</span>
              </>
            ) : b.t === "h2" ? (
              <input aria-label="Intertitre" className="jx-big" onChange={(e) => set(i, { ...b, text: e.target.value })} value={b.text} />
            ) : b.t === "quote" ? (
              <>
                <textarea aria-label="Citation" onChange={(e) => set(i, { ...b, text: e.target.value })} value={b.text} />
                <input aria-label="Auteur de la citation" onChange={(e) => set(i, { ...b, cite: e.target.value })} placeholder="Auteur de la citation (facultatif)" value={b.cite ?? ""} />
              </>
            ) : b.t === "image" ? (
              <>
                <ImageField onChange={(v) => set(i, { ...b, ...v, t: "image" })} value={b} />
                <label className="pro-field">
                  <span className="pro-label">Largeur</span>
                  <select onChange={(e) => set(i, { ...b, size: e.target.value as "normal" })} value={b.size ?? "normal"}>
                    <option value="normal">Colonne de texte</option>
                    <option value="wide">Large</option>
                    <option value="full">Pleine largeur (immersive)</option>
                  </select>
                </label>
              </>
            ) : b.t === "gallery" ? (
              <>
                {b.images.map((im, k) => (
                  <div key={k}>
                    <ImageField
                      label={`Image ${k + 1}`}
                      onChange={(v) => set(i, { ...b, images: b.images.map((x, z) => (z === k ? v : x)) })}
                      value={im}
                    />
                    <button className="pro-link pro-link-danger" onClick={() => set(i, { ...b, images: b.images.filter((_, z) => z !== k) })} type="button">
                      Retirer cette image
                    </button>
                  </div>
                ))}
                <div className="jx-row">
                  <button className="pro-btn-line" onClick={() => set(i, { ...b, images: [...b.images, { src: "" }] })} type="button">
                    Ajouter une image
                  </button>
                </div>
                <input onChange={(e) => set(i, { ...b, caption: e.target.value })} placeholder="Légende de la galerie et crédits" value={b.caption ?? ""} />
              </>
            ) : b.t === "video" ? (
              <VideoField b={b} set={(nb) => set(i, nb)} />
            ) : b.t === "products" ? (
              <>
                <input onChange={(e) => set(i, { ...b, title: e.target.value })} placeholder="Titre du bloc (facultatif), ex. La collection La Lollo" value={b.title ?? ""} />
                <ProductPicker
                  ids={b.ids}
                  known={known}
                  onChange={(ids, add) => {
                    if (add) onKnown(add);
                    set(i, { ...b, ids });
                  }}
                />
              </>
            ) : null}
          </div>
        </div>
      ))}
      <div className="jx-add">
        <span className="pro-label" style={{ width: "100%" }}>
          Ajouter un bloc
        </span>
        {(Object.keys(LABELS) as JBlock["t"][]).map((t) => (
          <button className="pro-btn-line" key={t} onClick={() => onChange([...body, emptyBlock(t)])} type="button">
            {LABELS[t]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function JournalTabs({ current }: { current: "articles" | "reglages" | "audience" }) {
  return (
    <nav aria-label="Journal" className="pro-tabs jx-tabs">
      <a aria-current={current === "articles" ? "page" : undefined} href="/pro/admin/journal">
        Articles
      </a>
      <a aria-current={current === "reglages" ? "page" : undefined} href="/pro/admin/journal-reglages">
        Rubriques, dossiers et auteurs
      </a>
      <a aria-current={current === "audience" ? "page" : undefined} href="/pro/admin/journal-audience">
        Audience et newsletter
      </a>
      <a href="/journal" rel="noreferrer" target="_blank">
        Voir le journal
      </a>
    </nav>
  );
}

