import { createFileRoute } from "@tanstack/react-router";

import { GlamFooter, GlamHeader } from "@/components/glam/chrome";
import { InquiryForm } from "@/components/glam/inquiry-form";
import { brands } from "@/glam-catalog";
import { breadcrumbLd, seo, webPageLd } from "@/lib/seo";

// Offer confirmed by the manager (Dec. 2026): professional prices, technical sheets and catalogues,
// made-to-order pieces, project study. Services (installation, delivery, warranty) are the ones listed on the home page.
const DESC =
  "Luminaires pour architectes, décorateurs, hôtels, restaurants et promoteurs : tarif professionnel, fiches techniques, commande sur mesure et étude de projet. Showroom à Agdal, Rabat.";

const OFFER: [string, string][] = [
  ["Tarif professionnel", "Des conditions de prix dédiées aux architectes, décorateurs, hôteliers, restaurateurs et promoteurs."],
  ["Fiches techniques et catalogues", "Dimensions, sources, finitions et photos des pièces pour vos dossiers et vos présentations clients."],
  ["Commande sur mesure", "Finitions, dimensions et modèles hors stock commandés auprès des fabricants pour votre projet."],
  ["Étude et conseil projet", "Sélection des luminaires pièce par pièce, à partir de vos plans et de l'ambiance recherchée."],
  ["Installation", "La pose est assurée par l'équipe GLAM."],
  ["Livraison et garantie", "Livraison partout au Maroc pour les commandes de plus de 40 000 MAD. Garantie 2 ans sur les luminaires, 5 ans sur les ampoules."],
];

const AUDIENCES: [string, string][] = [
  ["Architectes", "Un interlocuteur unique du choix sur plans jusqu'à la pose, avec les fiches techniques de chaque pièce."],
  ["Décorateurs d'intérieur", "Des pièces d'édition italiennes et européennes à présenter à vos clients, à voir allumées au showroom."],
  ["Hôtels et restaurants", "Suspensions, appliques et éclairage extérieur pour les halls, les salles, les chambres et les terrasses."],
  ["Promoteurs immobiliers", "Des sélections pour vos résidences et vos villas, au tarif professionnel."],
];

export const Route = createFileRoute("/professionnels")({
  head: () =>
    seo({
      description: DESC,
      jsonLd: [
        breadcrumbLd([
          ["Accueil", "/"],
          ["Professionnels", "/professionnels"],
        ]),
        webPageLd({ description: DESC, name: "Luminaires pour les professionnels", path: "/professionnels" }),
      ],
      path: "/professionnels",
      title: "Luminaires pour architectes et projets, Rabat | GLAM lighting",
    }),
  component: ProsPage,
});

function ProsPage() {
  return (
    <div className="glam">
      <GlamHeader solid />
      <main className="glam-page" id="contenu">
        <nav aria-label="Fil d'Ariane" className="glam-crumbs glam-crumbs-ink">
          <a href="/">Accueil</a> / Professionnels
        </nav>
        <header className="glam-page-head">
          <p className="glam-eyebrow">Architectes · Décorateurs · Hôtels et restaurants · Promoteurs</p>
          <h1 className="glam-h2">Luminaires pour vos projets</h1>
          <p className="glam-page-lead">
            GLAM lighting accompagne les professionnels du choix sur plans jusqu'à la pose, avec cinq maisons présentées allumées au showroom d'Agdal, à Rabat.
          </p>
          <p style={{ marginTop: "2rem" }}>
            <a className="glam-cta-rdv" href="#devis-projet">
              Demander un devis projet
            </a>
          </p>
        </header>

        <section aria-labelledby="offre" className="glam-services">
          <div className="glam-services-head">
            <h2 className="glam-h2" id="offre">
              Ce que nous proposons aux professionnels
            </h2>
          </div>
          <ul className="glam-services-grid">
            {OFFER.map(([t, d]) => (
              <li key={t}>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="pour-qui" className="glam-services" style={{ background: "transparent" }}>
          <div className="glam-services-head">
            <h2 className="glam-h2" id="pour-qui">
              Pour qui
            </h2>
          </div>
          <ul className="glam-services-grid">
            {AUDIENCES.map(([t, d]) => (
              <li key={t}>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="maisons" className="glam-services">
          <div className="glam-services-head">
            <h2 className="glam-h2" id="maisons">
              Les maisons
            </h2>
          </div>
          <nav aria-labelledby="maisons" className="glam-chips" style={{ maxWidth: "77rem", margin: "0 auto" }}>
            {brands.map((b) => (
              <a href={`/marques/${b.slug}`} key={b.slug}>
                {b.name}
              </a>
            ))}
          </nav>
        </section>

        <div className="glam-contact">
          <section aria-labelledby="compte-pro" className="glam-contact-card">
            <h2 className="glam-h3" id="compte-pro">
              Espace professionnel
            </h2>
            <p>Fiches techniques, devis et suivi de commande : ouvrez votre compte, il est validé par l'équipe GLAM.</p>
            <ul className="glam-contact-actions">
              <li>
                <a href="/pro/inscription">Ouvrir un compte professionnel</a>
              </li>
              <li>
                <a href="/pro/connexion">Déjà partenaire : accéder à l'espace pro</a>
              </li>
              <li>
                <a href="/contact#rendez-vous">Prendre rendez-vous au showroom</a>
              </li>
            </ul>
          </section>
          <div className="glam-contact-forms">
            <section aria-labelledby="devis-title" className="glam-form-block" id="devis-projet">
              <h2 className="glam-h3" id="devis-title">
                Demander un devis projet
              </h2>
              <p className="glam-form-intro">Type de projet, nombre de pièces, plans, délai : décrivez votre besoin, un conseiller vous recontacte.</p>
              <InquiryForm defaultProfile="architecte" kind="renseignement" />
            </section>
          </div>
        </div>
      </main>
      <GlamFooter />
    </div>
  );
}
