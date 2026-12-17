/**
 * Scenes of the GLAM lighting journey: one continuous film, cut into four
 * consecutive segments so each chapter owns a stretch of the same take.
 * Keep this array a module constant.
 */
import { createElement } from "react";

import type {
  ScrollScrubScene,
  ScrollScrubTheme,
} from "@/components/scroll-scrub/scroll-scrub";

export const scrollScrubTheme: ScrollScrubTheme = {
  accent: "#c9a66b",
  background: "#0e0d0c",
  ink: "#f2ede5",
  muted: "#b9aea2",
};

const FRAME_COUNTS: Record<string, [number, number]> = { "01": [90, 45], "02": [90, 45], "03": [90, 45], "04": [91, 46] };

export function media(n: string) {
  const [count, mobileCount] = FRAME_COUNTS[n] ?? [90, 45];
  return {
    frames: { base: `/assets/world/frames/scene-${n}`, count, mobileCount },
    clip: `/assets/world/scene-${n}.mp4`,
    mobileClip: `/assets/world/scene-${n}-mobile.mp4`,
    mobilePoster: `/assets/world/scene-${n}-mobile-poster.webp`,
    poster: `/assets/world/scene-${n}-poster.webp`,
  };
}

export const scrollScrubScenes: ScrollScrubScene[] = [
  {
    ...media("01"),
    actions: createElement(
      "a",
      { className: "glam-cta-hero", href: "#marques" },
      "Découvrir les marques",
    ),
    body: "Luminaires d'édition italiens et marques européennes, présentés allumés au showroom d'Agdal.",
    id: "scene-01",
    kicker: "Showroom · Agdal, Rabat",
    label: "Lumière",
    scroll: 1.5,
    title: "Pièces de lumière",
  },
  {
    ...media("02"),
    align: "right",
    body: "Masiero, Il Pezzo Mancante, Slamp, Iris Cristal et Eglo. Chaque pièce est choisie pour la lumière qu'elle donne autant que pour sa forme.",
    id: "scene-02",
    label: "Marques",
    scroll: 1.5,
    title: "Cinq marques, une sélection",
  },
  {
    ...media("03"),
    body: "Nappe C3 de Masiero, dessinée par Marco Zito : diffuseurs en verre Pyrex et LED intégrée. Au showroom, comparez les finitions avant de choisir.",
    id: "scene-03",
    label: "Matières",
    scroll: 1.5,
    title: "Une pièce se juge allumée",
  },
  {
    ...media("04"),
    align: "right",
    body: "L'équipe GLAM vous conseille, installe vos luminaires et assure le suivi.",
    id: "scene-04",
    label: "Service",
    scroll: 1.5,
    actions: createElement(
      "a",
      {
        className: "glam-cta-hero",
        href: "/produit/886-masiero-suspension-nappe-c3-v90",
      },
      "Voir la Nappe C3",
    ),
    tags: ["Conseil", "Installation", "Garantie 2 ans"],
    title: "Du choix à la pose",
  },
];

/** Builds the four scenes from the texts edited in the back-office (same films as above). */
export function scenesFromContent(
  texts: { kicker: string; label: string; title: string; body: string; ctaLabel: string; ctaHref: string; tags: string }[],
): ScrollScrubScene[] {
  return scrollScrubScenes.map((base, i) => {
    const t = texts[i];
    if (!t) return base;
    const tags = t.tags
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    return {
      ...base,
      actions: t.ctaLabel && t.ctaHref ? createElement("a", { className: "glam-cta-hero", href: t.ctaHref }, t.ctaLabel) : undefined,
      body: t.body,
      kicker: t.kicker || undefined,
      label: t.label,
      tags: tags.length ? tags : undefined,
      title: t.title,
    };
  });
}
