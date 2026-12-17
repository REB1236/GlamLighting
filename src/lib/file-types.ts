/**
 * The type of a stored file is decided by the server from its extension, never taken from the browser:
 * a file can then only be served as what its name says (an image, a PDF…), never as a web page.
 */
const TYPES: Record<string, string> = {
  "3dm": "application/octet-stream",
  avif: "image/avif",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  dwg: "application/acad",
  dxf: "application/dxf",
  heic: "image/heic",
  ies: "application/octet-stream",
  ifc: "application/octet-stream",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  ldt: "application/octet-stream",
  mp4: "video/mp4",
  pdf: "application/pdf",
  png: "image/png",
  rfa: "application/octet-stream",
  rvt: "application/octet-stream",
  skp: "application/octet-stream",
  webm: "video/webm",
  webp: "image/webp",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
};

export function mimeFor(name: string | null | undefined) {
  const ext = (name ?? "").toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  return TYPES[ext] ?? "application/octet-stream";
}

/** Only these open in the browser; everything else is downloaded. */
export function opensInline(name: string | null | undefined) {
  return /^(application\/pdf|image\/(jpeg|png|webp|avif)|video\/(mp4|webm))$/.test(mimeFor(name));
}

/** Headers that keep a served file from ever running as a page on the site. */
export function fileHeaders(name: string, extra: Record<string, string> = {}) {
  const inline = opensInline(name);
  return {
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`,
    "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'",
    "Content-Type": mimeFor(name),
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    ...extra,
  };
}
