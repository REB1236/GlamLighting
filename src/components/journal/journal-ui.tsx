import "@/glam.css";
import "@/journal.css";

import { Fragment, type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { GlamFooter, GlamHeader, ProductCard } from "@/components/glam/chrome";
import type { GlamCard } from "@/glam-catalog";
import { subscribeFn } from "@/lib/journal/journal.functions";
import {
  type JArticleCard,
  type JBlock,
  type JCategory,
  type JImage,
  longDate,
  monthYear,
  parseVideo,
  smallOf,
} from "@/lib/journal/types";

/* ---------- tracking ---------- */

export function track(articleId: number, kind: "view" | "product" | "share" | "inquiry", productId?: number) {
  try {
    const body = JSON.stringify({ a: articleId, k: kind, p: productId ?? 0 });
    if (navigator.sendBeacon) navigator.sendBeacon("/journal/api/track", new Blob([body], { type: "text/plain" }));
    else void fetch("/journal/api/track", { body, keepalive: true, method: "POST" });
  } catch {
    /* audience counters are best effort */
  }
}

/* ---------- reveal on scroll ---------- */

export function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(".j-reveal:not(.is-in)"));
    if (!("IntersectionObserver" in window)) {
      for (const el of els) el.classList.add("is-in");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const el of els) io.observe(el);
    return () => io.disconnect();
  });
}

/* ---------- inline text: [label](url) and **bold** ---------- */

export function RichText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /\[([^\]]{1,200})\]\(((?:https?:\/\/|mailto:|\/)[^)\s]{0,500})\)|\*\*([^*]{1,300})\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) {
      const external = /^https?:/.test(m[2]);
      out.push(
        <a href={m[2]} key={k++} {...(external ? { rel: "noreferrer", target: "_blank" } : {})}>
          {m[1]}
        </a>,
      );
    } else out.push(<strong key={k++}>{m[3]}</strong>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

/* ---------- page frame ---------- */

export function JournalPage({ children, solid = true }: { children: ReactNode; solid?: boolean }) {
  useReveal();
  return (
    <div className="glam j">
      <GlamHeader solid={solid} />
      <main id="contenu">{children}</main>
      <GlamFooter />
    </div>
  );
}

export function Masthead({ categories, current, compact, h1 }: { categories: JCategory[]; current?: string; compact?: boolean; h1?: boolean }) {
  const Title = h1 ? "h1" : "p";
  const now = new Date().toISOString().slice(0, 7);
  return (
    <header className={compact ? "j-mast j-mast-compact" : "j-mast"}>
      <div className="j-mast-top">
        <span>GLAM lighting · Rabat</span>
        <span>{monthYear(now)}</span>
      </div>
      <Title className="j-mast-title">
        <a href="/journal">
          Inspiration <em>&amp;</em> Journal
        </a>
      </Title>
      <nav aria-label="Rubriques du journal" className="j-sections">
        {categories.map((c) => (
          <a aria-current={current === c.slug ? "page" : undefined} href={`/journal/rubrique/${c.slug}`} key={c.slug}>
            {c.name}
          </a>
        ))}
      </nav>
    </header>
  );
}

/* ---------- article cards ---------- */

export function Img({ src, alt, sizes, eager, className }: { src: string | null | undefined; alt: string; sizes: string; eager?: boolean; className?: string }) {
  if (!src) return null;
  const small = smallOf(src);
  return (
    <img
      alt={alt}
      className={className}
      decoding="async"
      fetchPriority={eager ? "high" : undefined}
      loading={eager ? "eager" : "lazy"}
      sizes={sizes}
      src={src}
      srcSet={small !== src ? `${small} 800w, ${src} 2000w` : undefined}
    />
  );
}

export function ArticleCard({ a, size = "md", showExcerpt = true }: { a: JArticleCard; size?: "lg" | "md" | "sm" | "row"; showExcerpt?: boolean }) {
  const sizes = size === "lg" ? "(max-width: 900px) 100vw, 56vw" : size === "row" ? "12rem" : "(max-width: 900px) 100vw, 30vw";
  return (
    <a className={`j-card j-card-${size} j-reveal`} href={`/journal/${a.slug}`}>
      <span className="j-card-media">
        <Img alt={a.coverAlt ?? a.title} sizes={sizes} src={a.cover} />
      </span>
      <span className="j-card-body">
        <span className="j-kicker">{a.categoryName}</span>
        <span className="j-card-title">{a.title}</span>
        {showExcerpt && a.excerpt && size !== "row" ? <span className="j-card-excerpt">{a.subtitle ?? a.excerpt}</span> : null}
        <span className="j-card-meta j-meta">
          {longDate(a.publishAt)} · {a.minutes} min de lecture
        </span>
      </span>
    </a>
  );
}

/* ---------- newsletter ---------- */

export function Newsletter({ source }: { source: string }) {
  const [state, setState] = useState<"idle" | "busy" | "ok">("idle");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    setState("busy");
    setError(null);
    try {
      await subscribeFn({ data: { email, source } });
      setState("ok");
    } catch {
      setError("Cette adresse ne semble pas valide. Vérifiez-la et réessayez.");
      setState("idle");
    }
  }
  return (
    <section aria-labelledby="j-letter-title" className="j-letter">
      <div className="j-letter-in">
        <div className="j-reveal">
          <p className="j-kicker">Newsletter</p>
          <h2 id="j-letter-title">
            La lettre <em>GLAM</em>
          </h2>
          <p>Les nouveaux articles du journal, les pièces arrivées au showroom et les invitations à nos présentations, quelques fois par saison.</p>
        </div>
        <div className="j-reveal">
          {state === "ok" ? (
            <p className="j-letter-ok" role="status">
              Merci. Votre inscription est enregistrée.
            </p>
          ) : (
            <>
              <form onSubmit={submit}>
                <label className="sr-only" htmlFor={`nl-${source}`}>
                  Adresse e-mail
                </label>
                <input autoComplete="email" id={`nl-${source}`} name="email" placeholder="Votre adresse e-mail" required type="email" />
                <button disabled={state === "busy"} type="submit">
                  {state === "busy" ? "Envoi…" : "S'inscrire"}
                </button>
              </form>
              {error ? (
                <p className="j-letter-err" role="alert">
                  {error}
                </p>
              ) : null}
              <small>Votre adresse sert uniquement à l'envoi de la lettre GLAM lighting. Désinscription sur simple demande.</small>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- share ---------- */

export function Share({ title, url, image, articleId, tone }: { title: string; url: string; image?: string | null; articleId?: number; tone?: "nuit" }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && "share" in navigator), []);
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const hit = () => articleId && track(articleId, "share");
  const links: [string, string][] = [
    ["WhatsApp", `https://wa.me/?text=${t}%20${u}`],
    ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`],
    ["Pinterest", `https://pinterest.com/pin/create/button/?url=${u}&description=${t}${image ? `&media=${encodeURIComponent(image)}` : ""}`],
    ["X", `https://x.com/intent/post?url=${u}&text=${t}`],
    ["E-mail", `mailto:?subject=${t}&body=${u}`],
  ];
  return (
    <div className={`j-share${tone ? " j-meta-nuit" : ""}`}>
      <span className="j-meta">Partager</span>
      {links.map(([label, href]) => (
        <a href={href} key={label} onClick={hit} rel="noreferrer" target="_blank">
          {label}
        </a>
      ))}
      <button
        onClick={async () => {
          hit();
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2200);
          } catch {
            /* clipboard unavailable */
          }
        }}
        type="button"
      >
        {copied ? "Lien copié" : "Copier le lien"}
      </button>
      {canShare ? (
        <button
          onClick={() => {
            hit();
            void navigator.share({ title, url }).catch(() => undefined);
          }}
          type="button"
        >
          Plus…
        </button>
      ) : null}
    </div>
  );
}

/* ---------- lightbox and gallery ---------- */

function Lightbox({ images, start, onClose }: { images: JImage[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const n = images.length;
  const go = useCallback((d: number) => setI((v) => (v + d + n) % n), [n]);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus();
    };
  }, [go, onClose]);
  const im = images[i];
  return (
    <div aria-label="Galerie" aria-modal="true" className="j-lightbox" role="dialog">
      <div className="j-lightbox-top">
        <span>
          {i + 1} / {n}
        </span>
        <button aria-label="Fermer" onClick={onClose} ref={closeRef} type="button">
          ✕
        </button>
      </div>
      <div className="j-lightbox-img">
        <img alt={im.alt ?? ""} src={im.src} />
      </div>
      {n > 1 ? (
        <>
          <button aria-label="Image précédente" className="j-lightbox-prev" onClick={() => go(-1)} type="button">
            ←
          </button>
          <button aria-label="Image suivante" className="j-lightbox-next" onClick={() => go(1)} type="button">
            →
          </button>
        </>
      ) : null}
      <p className="j-lightbox-cap">{im.caption ?? im.alt ?? ""}</p>
    </div>
  );
}

function Gallery({ images, caption }: { images: JImage[]; caption?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const scroll = (d: number) => rail.current?.scrollBy({ behavior: "smooth", left: d * rail.current.clientWidth * 0.7 });
  return (
    <figure className="j-gallery j-reveal">
      <div className="j-rail" ref={rail}>
        {images.map((im, i) => (
          <button aria-label={`Agrandir : ${im.alt ?? `image ${i + 1}`}`} key={im.src + i} onClick={() => setOpen(i)} type="button">
            <img alt={im.alt ?? ""} decoding="async" height={im.h} loading="lazy" src={im.src} width={im.w} />
          </button>
        ))}
      </div>
      <div className="j-gallery-foot">
        <figcaption className="j-cap">
          {caption ? <RichText text={caption} /> : null}
        </figcaption>
        {images.length > 1 ? (
          <div className="j-gallery-nav">
            <button aria-label="Images précédentes" onClick={() => scroll(-1)} type="button">
              ←
            </button>
            <button aria-label="Images suivantes" onClick={() => scroll(1)} type="button">
              →
            </button>
          </div>
        ) : null}
      </div>
      {open != null ? <Lightbox images={images} onClose={() => setOpen(null)} start={open} /> : null}
    </figure>
  );
}

function Video({ url, caption }: { url: string; caption?: string }) {
  const v = parseVideo(url);
  const [play, setPlay] = useState(false);
  if (!v) return null;
  let inner: ReactNode;
  if (v.kind === "file")
    inner = (
      <video className="j-video" controls playsInline preload="metadata" src={v.id}>
        <track kind="captions" />
      </video>
    );
  else if (play)
    inner = (
      <div className="j-video">
        <iframe
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          src={v.kind === "youtube" ? `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0` : `https://player.vimeo.com/video/${v.id}?autoplay=1`}
          title={caption ?? "Vidéo"}
        />
      </div>
    );
  else
    inner = (
      <button aria-label={`Lire la vidéo${caption ? ` : ${caption}` : ""}`} className="j-video" onClick={() => setPlay(true)} type="button">
        {v.kind === "youtube" ? <img alt="" loading="lazy" src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} /> : null}
        <span className="j-video-play">Lire</span>
      </button>
    );
  return (
    <figure className="j-fig j-fig-wide j-reveal">
      {inner}
      {caption ? (
        <figcaption className="j-cap">
          <RichText text={caption} />
        </figcaption>
      ) : null}
    </figure>
  );
}

function ImageBlock({ b }: { b: Extract<JBlock, { t: "image" }> }) {
  const [open, setOpen] = useState(false);
  const size = b.size ?? "normal";
  return (
    <figure className={`j-fig j-fig-${size} j-reveal`}>
      <button aria-label={`Agrandir : ${b.alt ?? "image"}`} className="j-zoom" onClick={() => setOpen(true)} type="button">
        <img alt={b.alt ?? ""} decoding="async" height={b.h} loading="lazy" sizes={size === "full" ? "100vw" : size === "wide" ? "(max-width: 1100px) 100vw, 68rem" : "(max-width: 700px) 100vw, 40rem"} src={b.src} srcSet={smallOf(b.src) !== b.src ? `${smallOf(b.src)} 800w, ${b.src} ${b.w ?? 2000}w` : undefined} width={b.w} />
      </button>
      {b.caption ? (
        <figcaption className="j-cap">
          <RichText text={b.caption} />
        </figcaption>
      ) : null}
      {open ? <Lightbox images={[b]} onClose={() => setOpen(false)} start={0} /> : null}
    </figure>
  );
}

function InlineProducts({ b, cards, onProduct }: { b: Extract<JBlock, { t: "products" }>; cards: Record<number, GlamCard>; onProduct: (id: number) => void }) {
  const list = b.ids.map((id) => cards[id]).filter(Boolean);
  if (!list.length) return null;
  if (list.length === 1) {
    const p = list[0];
    return (
      <aside aria-label="Discover the collection" className="j-inline-products j-reveal">
        <div className="j-inline-one">
          <div onClickCapture={() => onProduct(p.id)}>
            <ProductCard p={p} />
          </div>
          <div>
            <p className="j-kicker">Discover the collection</p>
            <p>
              {p.name}, {p.brand}. {p.detail}
            </p>
            <a className="j-link" href={`/produit/${p.slug}`} onClick={() => onProduct(p.id)}>
              Voir la fiche produit
            </a>
          </div>
        </div>
      </aside>
    );
  }
  return (
    <aside aria-label={b.title || "Discover the collection"} className="j-inline-products j-reveal">
      <p className="j-kicker">Discover the collection{b.title ? ` · ${b.title}` : ""}</p>
      <div className="glam-grid">
        {list.map((p) => (
          <div key={p.id} onClickCapture={() => onProduct(p.id)}>
            <ProductCard p={p} />
          </div>
        ))}
      </div>
    </aside>
  );
}

export function Blocks({ body, cards, onProduct }: { body: JBlock[]; cards: Record<number, GlamCard>; onProduct: (id: number) => void }) {
  return (
    <>
      {body.map((b, i) => (
        <Fragment key={i}>
          {b.t === "p" ? (
            <p className="j-p">
              <RichText text={b.text} />
            </p>
          ) : b.t === "h2" ? (
            <h2 className="j-h2 j-reveal">{b.text}</h2>
          ) : b.t === "quote" ? (
            <blockquote className="j-quote j-reveal">
              <p>{b.text}</p>
              {b.cite ? <cite>{b.cite}</cite> : null}
            </blockquote>
          ) : b.t === "image" ? (
            <ImageBlock b={b} />
          ) : b.t === "gallery" ? (
            <Gallery caption={b.caption} images={b.images} />
          ) : b.t === "video" ? (
            <Video caption={b.caption} url={b.url} />
          ) : b.t === "products" ? (
            <InlineProducts b={b} cards={cards} onProduct={onProduct} />
          ) : null}
        </Fragment>
      ))}
    </>
  );
}

/** JSON-LD, safe to embed in a script tag. */
export function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
