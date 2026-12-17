// Shared types and pure helpers for the Inspiration & Journal magazine.
import { z } from "zod";

import type { GlamCard } from "@/glam-catalog";

export interface JImage {
  src: string;
  /** Lighter version for grids, when one exists. */
  s?: string;
  w?: number;
  h?: number;
  alt?: string;
  caption?: string;
}

export type JBlock =
  | { t: "p"; text: string }
  | { t: "h2"; text: string }
  | { t: "quote"; text: string; cite?: string }
  | ({ t: "image"; size?: "normal" | "wide" | "full" } & JImage)
  | { t: "gallery"; caption?: string; images: JImage[] }
  | { t: "video"; url: string; caption?: string }
  | { t: "products"; title?: string; ids: number[] };

const url = z
  .string()
  .trim()
  .max(600)
  .refine((v) => v === "" || v.startsWith("/") || /^https:\/\//.test(v), "Adresse d'image ou de vidéo invalide.");
const img = z.object({
  alt: z.string().trim().max(240).optional(),
  caption: z.string().trim().max(400).optional(),
  h: z.number().int().positive().max(20000).optional(),
  s: url.optional(),
  src: url,
  w: z.number().int().positive().max(20000).optional(),
});

export const blockSchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("p"), text: z.string().max(6000) }),
  z.object({ t: z.literal("h2"), text: z.string().max(200) }),
  z.object({ cite: z.string().max(160).optional(), t: z.literal("quote"), text: z.string().max(600) }),
  img.extend({ size: z.enum(["normal", "wide", "full"]).optional(), t: z.literal("image") }),
  z.object({ caption: z.string().max(400).optional(), images: z.array(img).max(24), t: z.literal("gallery") }),
  z.object({ caption: z.string().max(400).optional(), t: z.literal("video"), url }),
  z.object({ ids: z.array(z.number().int().positive()).max(12), t: z.literal("products"), title: z.string().max(120).optional() }),
]);
export const bodySchema = z.array(blockSchema).max(200);

export function parseBody(raw: string | null | undefined): JBlock[] {
  try {
    const r = bodySchema.safeParse(JSON.parse(raw || "[]"));
    return r.success ? (r.data as JBlock[]) : [];
  } catch {
    return [];
  }
}

export function readingMinutes(body: JBlock[], excerpt?: string | null) {
  let words = (excerpt ?? "").split(/\s+/).length;
  for (const b of body) if ("text" in b && typeof b.text === "string") words += b.text.split(/\s+/).length;
  return Math.max(2, Math.round(words / 200));
}

/** Small version of a journal image, when the site holds one. */
export function smallOf(src: string | null | undefined) {
  if (!src) return "";
  return /^\/assets\/journal\/[^/]+\.webp$/.test(src) && !src.endsWith("-s.webp") ? src.replace(/\.webp$/, "-s.webp") : src;
}

export interface JCategory {
  slug: string;
  name: string;
  kicker: string | null;
  description: string | null;
  cover: string | null;
  count: number;
}

export interface JArticleCard {
  id: number;
  slug: string;
  title: string;
  subtitle: string | null;
  excerpt: string | null;
  category: string;
  categoryName: string;
  cover: string | null;
  coverAlt: string | null;
  publishAt: string | null;
  author: string | null;
  minutes: number;
  dossier: { slug: string; title: string } | null;
}

export interface JDossier {
  id: number;
  slug: string;
  title: string;
  kicker: string | null;
  description: string | null;
  cover: string | null;
  articles: JArticleCard[];
}

export interface JArticle extends JArticleCard {
  body: JBlock[];
  coverCredit: string | null;
  layout: "full" | "split";
  seoTitle: string | null;
  seoDescription: string | null;
  ogImage: string | null;
  updatedAt: string;
  authorRole: string | null;
  authorBio: string | null;
  products: GlamCard[];
  /** Cards for products named inside the body. */
  inline: Record<number, GlamCard>;
  related: JArticleCard[];
  preview: boolean;
}

export const JOURNAL_STATUS: Record<string, string> = { draft: "Brouillon", published: "Publié", scheduled: "Programmé" };

/** "2026-11-20 09:00:00" (UTC) → "20 novembre 2026". */
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export function longDate(v: string | null | undefined) {
  const m = v?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "";
}
export function monthYear(v: string) {
  const m = v.match(/^(\d{4})-(\d{2})/);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "";
}

export function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

/** YouTube / Vimeo / direct file. */
export function parseVideo(u: string): { kind: "youtube" | "vimeo" | "file"; id: string } | null {
  const yt = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,20})/);
  if (yt) return { id: yt[1], kind: "youtube" };
  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d{5,12})/);
  if (vm) return { id: vm[1], kind: "vimeo" };
  if (/\.(mp4|webm)(\?|$)/i.test(u) || u.startsWith("/journal/media/")) return { id: u, kind: "file" };
  return null;
}
