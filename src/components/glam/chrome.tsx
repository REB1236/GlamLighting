import "@/glam.css";

import { useEffect, useState } from "react";

import type { GlamCard } from "@/glam-catalog";
import { telHref, whatsappHref } from "@/lib/site/content";

import { useSiteChrome } from "./site-chrome";

/** Appointment form (contact page). Replaces the former e-mail link. */
export const MAIL_RDV = "/contact#rendez-vous";
export const MAIL_PRO =
  "mailto:contact@glamlighting.ma?subject=Catalogue%20professionnel";
export const MAPS =
  "https://www.google.com/maps/search/?api=1&query=GLAM+Lighting+20+rue+du+16+Novembre+Agdal+Rabat";

export function GlamHeader({ solid = false }: { solid?: boolean }) {
  const [open, setOpen] = useState(false);
  const [past, setPast] = useState(false);
  // Over the home film the header stays transparent; past it, it turns solid so the logo stays readable on light pages.
  useEffect(() => {
    if (solid) return;
    const onScroll = () => {
      const hero = document.querySelector<HTMLElement>(".scroll-scrub");
      const limit = hero ? hero.offsetTop + hero.offsetHeight - 80 : 200;
      setPast(window.scrollY > limit);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [solid]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.documentElement.classList.add("glam-menu-open");
    window.addEventListener("keydown", close);
    return () => {
      document.documentElement.classList.remove("glam-menu-open");
      window.removeEventListener("keydown", close);
    };
  }, [open]);
  const site = useSiteChrome();
  const links: [string, string][] = [
    ["/marques", "Marques"],
    ["/categories", "Catégories"],
    ["/journal", "Journal"],
    ["/professionnels", "Professionnels"],
    ["/contact", "Showroom"],
    ["/pro", "Espace pro"],
  ];
  return (
    <header className={`glam-header${solid ? " glam-header-solid" : ""}${open ? " glam-header-open" : ""}${past ? " glam-header-past" : ""}`}>
      <a aria-label="GLAM lighting, accueil" className="glam-logo" href="/">
        <img alt="GLAM lighting" height="48" src="/assets/glam/logo-on-nuit.png" width="158" />
      </a>
      <nav aria-label="Navigation principale" className="glam-nav">
        {links.map(([href, label]) => (
          <a href={href} key={href}>
            {label}
          </a>
        ))}
      </nav>
      <a aria-label="Rechercher une pièce" className="glam-search-btn" href="/recherche">
        <svg aria-hidden="true" fill="none" height="18" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" width="18">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      </a>
      <a className="glam-cta-rdv" href={MAIL_RDV}>
        Prendre rendez-vous
      </a>
      <button aria-controls="glam-menu" aria-expanded={open} className="glam-menu-btn" onClick={() => setOpen((v) => !v)} type="button">
        <span aria-hidden="true" className="glam-menu-icon" />
        <span className="glam-sr">{open ? "Fermer le menu" : "Ouvrir le menu"}</span>
      </button>
      {open ? (
        <div className="glam-menu" id="glam-menu">
          <form action="/recherche" className="glam-menu-search" method="get" role="search">
            <input aria-label="Rechercher une pièce" enterKeyHint="search" name="q" placeholder="Nom ou référence…" type="search" />
          </form>
          <nav aria-label="Menu">
            {links.map(([href, label]) => (
              <a href={href} key={href} onClick={() => setOpen(false)}>
                {label}
              </a>
            ))}
          </nav>
          <div className="glam-menu-actions">
            <a className="glam-cta-hero" href={MAIL_RDV}>
              Prendre rendez-vous
            </a>
            <a className="glam-menu-tel" href={telHref(site.contact.phone)}>
              Appeler le showroom · {site.contact.phone}
            </a>
          </div>
        </div>
      ) : null}
    </header>
  );
}

export function WhatsAppButton() {
  const { contact } = useSiteChrome();
  const href = contact.whatsapp ? whatsappHref(contact.whatsapp, "Bonjour GLAM lighting, ") : null;
  if (!href) return null;
  return (
    <a aria-label="Écrire au showroom sur WhatsApp" className="glam-wa-float" href={href} rel="noreferrer" target="_blank">
      <svg aria-hidden="true" fill="currentColor" height="26" viewBox="0 0 24 24" width="26">
        <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.98L2 22l5.17-1.5A9.93 9.93 0 1 0 12.04 2Zm0 18.13a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.07.89.9-2.99-.2-.31a8.2 8.2 0 1 1 6.85 3.74Zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.56.12-.16.25-.64.8-.79.97-.14.16-.29.18-.54.06a6.7 6.7 0 0 1-1.97-1.22 7.4 7.4 0 0 1-1.37-1.7c-.14-.25 0-.38.11-.5.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.07-.12-.56-1.35-.77-1.85-.2-.48-.4-.42-.56-.43h-.48c-.16 0-.43.06-.66.31-.22.25-.86.84-.86 2.05 0 1.2.88 2.37 1 2.53.12.17 1.74 2.65 4.21 3.72.59.25 1.05.4 1.4.52.6.19 1.13.16 1.56.1.48-.07 1.46-.6 1.67-1.18.2-.58.2-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z" />
      </svg>
    </a>
  );
}

export function GlamFooter() {
  const site = useSiteChrome();
  const c = site.contact;
  const wa = c.whatsapp ? whatsappHref(c.whatsapp) : null;
  return (
    <footer className="glam-footer">
      <div className="glam-footer-grid">
        <div className="glam-footer-brand">
          <img alt="GLAM lighting, illuminate your life" height="76" loading="lazy" src="/assets/glam/logo-on-nuit.png" width="250" />
          <p>Showroom de luminaires d'édition, Agdal, Rabat.</p>
          <a className="glam-footer-cta" href="/contact#rendez-vous">
            Prendre rendez-vous
          </a>
        </div>
        <nav aria-label="Marques" className="glam-footer-col">
          <p className="glam-footer-title">Marques</p>
          {site.brands.map((b) => (
            <a href={`/marques/${b.slug}`} key={b.slug}>
              {b.name}
            </a>
          ))}
          <a href="/marques">Toutes les marques</a>
        </nav>
        <nav aria-label="Catégories" className="glam-footer-col">
          <p className="glam-footer-title">Catégories</p>
          {site.categories.map((cat) => (
            <a href={`/categories/${cat.slug}`} key={cat.slug}>
              {cat.name}
            </a>
          ))}
        </nav>
        <nav aria-label="GLAM lighting" className="glam-footer-col">
          <p className="glam-footer-title">GLAM lighting</p>
          <a href="/journal">Inspiration &amp; Journal</a>
          <a href="/contact">Contact et showroom</a>
          <a href="/professionnels">Professionnels et architectes</a>
          <a href="/pro">Espace professionnel</a>
          <a href="/recherche">Rechercher une pièce</a>
          <a href="https://www.instagram.com/glamlightingmaroc/" rel="noreferrer" target="_blank">
            Instagram
          </a>
        </nav>
        <div className="glam-footer-col">
          <p className="glam-footer-title">Showroom</p>
          <address>
            {c.address.split("\n").map((l) => (
              <span key={l}>{l}</span>
            ))}
          </address>
          <span>{c.hours}</span>
          <a href={telHref(c.phone)}>{c.phone}</a>
          {wa ? (
            <a href={wa} rel="noreferrer" target="_blank">
              WhatsApp
            </a>
          ) : null}
          {c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : null}
          <a href={c.mapsUrl} rel="noreferrer" target="_blank">
            Itinéraire
          </a>
        </div>
      </div>
      <div className="glam-footer-bottom">
        <p className="glam-footer-legal">GLAM lighting SARL · 20, rue du 16 Novembre, Agdal, Rabat · RC 140093 · IF 18740273 · ICE 000739972000040</p>
        <nav aria-label="Informations légales">
          <a href="/mentions-legales">Mentions légales</a>
          <a href="/confidentialite">Confidentialité</a>
        </nav>
      </div>
      <WhatsAppButton />
    </footer>
  );
}

export function ProductCard({ p }: { p: GlamCard }) {
  const image = p.img;
  return (
    <a className="glam-card" href={`/produit/${p.slug}`}>
      <span className={`glam-card-media glam-bg-${image.bg}`}>
        <img
          alt={`${p.name}, ${p.brand}`}
          decoding="async"
          height={600}
          loading="lazy"
          sizes="(max-width: 40rem) 50vw, 18rem"
          src={image.s}
          srcSet={`${image.s} 480w, ${image.src} ${image.w}w`}
          width={480}
        />
      </span>
      <span className="glam-card-brand">{p.brand}</span>
      <span className="glam-card-name">{p.name}</span>
      <span className="glam-card-detail">{p.detail}</span>
      <span className="glam-card-price">{p.price}</span>
    </a>
  );
}
