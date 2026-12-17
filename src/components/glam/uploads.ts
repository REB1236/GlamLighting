import { upload } from "@vercel/blob/client";

import { registerDocumentFn, registerMediaFn, uploadModeFn } from "@/lib/admin/media.functions";

let mode: Promise<{ direct: boolean }> | null = null;

function safeName(name: string) {
  return name.replace(/[^\w.\-]+/g, "_").slice(-120);
}

/** Sends a photo or a video to the site storage, straight to Vercel Blob when it is available. */
export async function uploadMediaFile(file: File, onProgress?: (pct: number) => void): Promise<{ id: number; url: string }> {
  mode ??= uploadModeFn();
  const { direct } = await mode;
  if (direct) {
    const key = `journal/${crypto.randomUUID()}-${safeName(file.name)}`;
    await upload(key, file, {
      access: "public",
      contentType: file.type || undefined,
      handleUploadUrl: "/pro/api/blob",
      multipart: file.size > 20 * 1024 * 1024,
      onUploadProgress: onProgress ? (e) => onProgress(Math.round(e.percentage)) : undefined,
    });
    return registerMediaFn({ data: { filename: file.name, key, mime: file.type || undefined, size: file.size } });
  }
  const fd = new FormData();
  fd.set("purpose", "journal");
  fd.set("file", file);
  const r = await fetch("/pro/api/upload", { body: fd, method: "POST" });
  const j = (await r.json().catch(() => ({}))) as { id?: number; url?: string; error?: string };
  if (!r.ok || !j.url || !j.id) throw new Error(j.error ?? "Envoi impossible.");
  return { id: j.id, url: j.url };
}

export interface DocumentMeta {
  brand?: string;
  kind: "fiche" | "dwg" | "bim" | "ies" | "notice" | "certification" | "catalogue";
  min_tier: "partner" | "premium" | "signature";
  productRef?: string;
  title?: string;
}

/** Sends a technical document (PDF, DWG, BIM…) to the storage and adds it to the library. */
export async function uploadDocumentFile(file: File, meta: DocumentMeta, onProgress?: (pct: number) => void) {
  mode ??= uploadModeFn();
  const { direct } = await mode;
  if (direct) {
    const key = `document/${crypto.randomUUID()}-${safeName(file.name)}`;
    await upload(key, file, {
      access: "public",
      contentType: file.type || undefined,
      handleUploadUrl: "/pro/api/blob",
      multipart: file.size > 20 * 1024 * 1024,
      onUploadProgress: onProgress ? (e) => onProgress(Math.round(e.percentage)) : undefined,
    });
    return registerDocumentFn({ data: { ...meta, filename: file.name, key, size: file.size } });
  }
  const fd = new FormData();
  fd.set("purpose", "document");
  fd.set("file", file);
  for (const [k, v] of Object.entries(meta)) if (v) fd.set(k, v);
  const r = await fetch("/pro/api/upload", { body: fd, method: "POST" });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!r.ok) throw new Error(j.error ?? "Envoi impossible.");
  return { ok: true };
}
