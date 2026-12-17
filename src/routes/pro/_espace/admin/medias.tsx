import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { uploadMediaFile } from "@/components/glam/uploads";
import { Empty, fmtDate, fmtSize, Notice, PageHead, useAction } from "@/components/glam/pro-ui";
import { deleteMediaFn, mediaLibraryFn } from "@/lib/admin/media.functions";
import { can } from "@/lib/pro/perms";
import { searchText } from "@/lib/search-param";

export const Route = createFileRoute("/pro/_espace/admin/medias")({
  validateSearch: z.object({ kind: z.enum(["all", "image", "video"]).optional().catch(undefined), q: searchText().optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => mediaLibraryFn({ data: deps }),
  head: () => ({ meta: [{ title: "Médiathèque · Administration | GLAM lighting" }] }),
  component: Media,
});

/** Big photos are resized in the browser before sending: lighter for visitors, faster to upload. */
async function shrink(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1_500_000) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/webp", 0.86));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, ".webp"), { type: "image/webp" }) : file;
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Media() {
  const d = Route.useLoaderData();
  const s = Route.useSearch();
  const { me } = Route.useRouteContext();
  const edit = can(me.user.role, "media", "edit");
  const { act, error } = useAction();
  const [sending, setSending] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  async function send(files: FileList) {
    setMsg(null);
    let n = 0;
    for (const raw of Array.from(files)) {
      try {
        setSending(`${raw.name}…`);
        const f = await shrink(raw);
        await uploadMediaFile(f, (p) => setSending(`${raw.name} : ${p} %`));
        n++;
      } catch (e) {
        setMsg(`${raw.name} : ${e instanceof Error ? e.message : "envoi impossible"}`);
      }
    }
    setSending(null);
    if (n) await act(async () => ({ ok: true }));
  }

  return (
    <>
      <PageHead kicker="Médiathèque" lead="Photos et vidéos du site (journal, page d'accueil, fiches produits ajoutées). Les grandes photos sont allégées automatiquement à l'envoi." title="Photos et vidéos">
        {edit ? (
          <label className="pro-btn">
            {sending ? "Envoi en cours…" : "Ajouter des fichiers"}
            <input accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm" disabled={Boolean(sending)} hidden multiple onChange={(e) => e.target.files && send(e.target.files)} type="file" />
          </label>
        ) : null}
      </PageHead>
      {sending ? <Notice>{sending}</Notice> : null}
      {msg ? <Notice tone="error">{msg}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="ax-filters">
        <div className="pro-chips">
          {(
            [
              ["all", "Tout"],
              ["image", "Photos"],
              ["video", "Vidéos"],
            ] as const
          ).map(([k, v]) => (
            <a aria-pressed={(s.kind ?? "all") === k} href={`/pro/admin/medias?kind=${k}`} key={k}>
              {v}
            </a>
          ))}
        </div>
        <span className="pro-muted pro-small">
          {d.count} fichier(s) · {fmtSize(d.totalSize)} · plus {d.productPhotos} photos produits intégrées au catalogue
        </span>
      </div>
      {d.list.length ? (
        <ul className="ax-media">
          {d.list.map((m) => (
            <li key={m.id}>
              <a className="ax-media-thumb" href={m.url} rel="noreferrer" target="_blank">
                {(m.mime ?? "").startsWith("video") ? <video muted preload="metadata" src={`${m.url}#t=0.5`} /> : <img alt="" loading="lazy" src={m.url} />}
              </a>
              <p className="ax-media-name" title={m.filename}>
                {m.filename}
              </p>
              <p className="pro-muted pro-small">
                {fmtSize(m.size)} · {fmtDate(m.created_at)}
              </p>
              <p className="pro-small">{m.used.length ? <span title={m.used.join(", ")}>Utilisé : {m.used.join(", ")}</span> : <span className="pro-muted">Non utilisé</span>}</p>
              <div className="ax-media-actions">
                <button
                  className="pro-btn-line"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(new URL(m.url, window.location.origin).href);
                    setCopied(m.id);
                  }}
                  type="button"
                >
                  {copied === m.id ? "Copié" : "Copier le lien"}
                </button>
                {edit && !m.used.length ? (
                  <button
                    aria-label={`Supprimer ${m.filename}`}
                    className="pro-icon-btn"
                    onClick={() => window.confirm("Supprimer définitivement ce fichier ?") && act(() => deleteMediaFn({ data: { id: m.id } }))}
                    type="button"
                  >
                    ×
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="Aucun fichier">Les photos envoyées depuis le journal, la page d'accueil ou les fiches produits apparaissent ici.</Empty>
      )}
    </>
  );
}
