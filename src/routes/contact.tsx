import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { GlamFooter, GlamHeader } from "@/components/glam/chrome";
import { InquiryForm } from "@/components/glam/inquiry-form";
import { useSiteChrome } from "@/components/glam/site-chrome";
import { brands } from "@/glam-catalog";
import { breadcrumbLd, seo, webPageLd } from "@/lib/seo";
import { telHref, whatsappHref } from "@/lib/site/content";

const DESC =
  "Prendre rendez-vous au showroom GLAM lighting, 20 rue du 16 Novembre, Agdal, Rabat, ou demander un devis : téléphone, WhatsApp, e-mail et formulaire.";

export const Route = createFileRoute("/contact")({
  validateSearch: z.object({ marque: z.string().max(40).optional().catch(undefined) }),
  head: () =>
    seo({
      description: DESC,
      jsonLd: [
        breadcrumbLd([
          ["Accueil", "/"],
          ["Contact et rendez-vous", "/contact"],
        ]),
        webPageLd({ description: DESC, name: "Contact et rendez-vous", path: "/contact", type: "ContactPage" }),
      ],
      path: "/contact",
      title: "Contact et rendez-vous au showroom d'Agdal | GLAM lighting",
    }),
  component: ContactPage,
});

function ContactPage() {
  const { marque } = Route.useSearch();
  const brand = marque ? brands.find((b) => b.slug === marque)?.name : undefined;
  const { contact: c } = useSiteChrome();
  const wa = c.whatsapp ? whatsappHref(c.whatsapp, "Bonjour GLAM lighting, ") : null;
  return (
    <div className="glam">
      <GlamHeader solid />
      <main className="glam-page" id="contenu">
        <nav aria-label="Fil d'Ariane" className="glam-crumbs glam-crumbs-ink">
          <a href="/">Accueil</a> / Contact
        </nav>
        <header className="glam-page-head">
          <p className="glam-eyebrow">Le showroom</p>
          <h1 className="glam-h2">Contact et rendez-vous</h1>
          <p className="glam-page-lead">Venez voir les pièces allumées, comparer les finitions et préparer votre projet avec un conseiller.</p>
        </header>

        <div className="glam-contact">
          <section aria-labelledby="coords" className="glam-contact-card">
            <h2 className="glam-h3" id="coords">
              Showroom GLAM lighting
            </h2>
            <address>
              {c.address.split("\n").map((l) => (
                <span key={l}>{l}</span>
              ))}
            </address>
            <p>{c.hours}</p>
            <ul className="glam-contact-actions">
              <li>
                <a href={telHref(c.phone)}>Appeler · {c.phone}</a>
              </li>
              {wa ? (
                <li>
                  <a href={wa} rel="noreferrer" target="_blank">
                    WhatsApp
                  </a>
                </li>
              ) : null}
              {c.email ? (
                <li>
                  <a href={`mailto:${c.email}`}>{c.email}</a>
                </li>
              ) : null}
              <li>
                <a href={c.mapsUrl} rel="noreferrer" target="_blank">
                  Itinéraire Google Maps
                </a>
              </li>
            </ul>
          </section>

          <div className="glam-contact-forms">
            <section aria-labelledby="rdv-title" className="glam-form-block" id="rendez-vous">
              <h2 className="glam-h3" id="rdv-title">
                Prendre rendez-vous
              </h2>
              <p className="glam-form-intro">Choisissez une date : un conseiller vous appelle pour confirmer l'heure.</p>
              <InquiryForm brand={brand} kind="rdv" />
            </section>
            <section aria-labelledby="devis-title" className="glam-form-block" id="devis">
              <h2 className="glam-h3" id="devis-title">
                Demander un devis ou un renseignement
              </h2>
              <p className="glam-form-intro">Une référence, une quantité, un projet complet : décrivez votre besoin, nous revenons vers vous.</p>
              <InquiryForm kind="renseignement" />
            </section>
          </div>
        </div>
      </main>
      <GlamFooter />
    </div>
  );
}
