// Prepares product photos in the browser before sending them: a large version for the product page
// and a light one for the grids, both in WebP, so the site stays fast whatever the size of the original.
import type { GlamImage } from "@/glam-catalog";

import { uploadMedia } from "@/components/journal/journal-editor";

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("Image illisible. Utilisez une photo JPG, PNG ou WebP."));
    im.src = url;
  });
}

function draw(im: HTMLImageElement, maxW: number, maxH: number) {
  const s = Math.min(1, maxW / im.naturalWidth, maxH / im.naturalHeight);
  const c = document.createElement("canvas");
  c.width = Math.round(im.naturalWidth * s);
  c.height = Math.round(im.naturalHeight * s);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Votre navigateur ne peut pas préparer l'image.");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(im, 0, 0, c.width, c.height);
  return c;
}

function toFile(c: HTMLCanvasElement, name: string, quality: number): Promise<File> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(new File([b], name, { type: "image/webp" })) : reject(new Error("Conversion impossible."))), "image/webp", quality),
  );
}

/** True when the photo's corners are white: a packshot on white background. */
function whiteCorners(c: HTMLCanvasElement) {
  const ctx = c.getContext("2d");
  if (!ctx) return false;
  const pts = [
    [2, 2],
    [c.width - 3, 2],
    [2, c.height - 3],
    [c.width - 3, c.height - 3],
  ];
  return pts.every(([x, y]) => {
    const d = ctx.getImageData(x, y, 1, 1).data;
    return d[0] > 238 && d[1] > 238 && d[2] > 238;
  });
}

export async function uploadProductPhoto(file: File): Promise<GlamImage> {
  const im = await loadImage(file);
  const big = draw(im, 1600, 2000);
  const small = draw(im, 600, 750);
  const stem = file.name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 60) || "photo";
  const [src, s] = await Promise.all([uploadMedia(await toFile(big, `${stem}.webp`, 0.86)), uploadMedia(await toFile(small, `${stem}-s.webp`, 0.8))]);
  return { bg: whiteCorners(big) ? "pack" : "cover", h: big.height, s, src, w: big.width };
}
