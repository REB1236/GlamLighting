import { createFileRoute } from "@tanstack/react-router";

import { GlamFooter, GlamHeader } from "@/components/glam/chrome";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/mentions-legales")({
  head: () =>
    seo({
      description: "Mentions légales du site glamlighting.ma : éditeur GLAM lighting SARL, Agdal, Rabat, hébergement et propriété intellectuelle.",
      path: "/mentions-legales",
      title: "Mentions légales | GLAM lighting",
    }),
  component: Legal,
});

function Legal() {
  return (
    <div className="glam">
      <GlamHeader solid />
      <main className="glam-page glam-legal" id="contenu">
        <nav aria-label="Fil d'Ariane" className="glam-crumbs glam-crumbs-ink">
          <a href="/">Accueil</a> / Mentions légales
        </nav>
        <h1 className="glam-h2">Mentions légales</h1>

        <h2>Éditeur du site</h2>
        <p>
          GLAM lighting SARL
          <br />
          20, rue du 16 Novembre, Agdal, Rabat, Maroc
          <br />
          RC 140093 · IF 18740273 · ICE 000739972000040 · Patente 25700292
          <br />
          Contact : <a href="mailto:contact@glamlighting.ma">contact@glamlighting.ma</a> · <a href="tel:+212537670262">05 37 67 02 62</a>
        </p>
        <p>Directeur de la publication : le gérant de GLAM lighting SARL.</p>

        <h2>Hébergement</h2>
        <p>
          Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis ·{" "}
          <a href="https://vercel.com" rel="noreferrer" target="_blank">
            vercel.com
          </a>
        </p>

        <h2>Produits, prix et informations techniques</h2>
        <p>
          Les descriptions, dimensions et caractéristiques techniques proviennent des fabricants et sont données à titre indicatif ; elles sont confirmées au moment de la commande. Les prix affichés sont ceux du showroom ; certaines marques sont proposées sur demande ou sur commande. Le site présente les collections et ne permet pas d'acheter en ligne.
        </p>

        <h2>Propriété intellectuelle</h2>
        <p>
          Les textes, la mise en page et le logo GLAM lighting sont la propriété de GLAM lighting SARL. Les photographies de produits et les marques citées (Masiero, Il Pezzo Mancante, Slamp, Iris Cristal, Eglo) appartiennent à leurs fabricants respectifs et sont reproduites dans le cadre de leur distribution. Toute reproduction sans autorisation est interdite.
        </p>

        <h2>Données personnelles</h2>
        <p>
          Le traitement des informations envoyées par les formulaires est décrit dans la <a href="/confidentialite">politique de confidentialité</a>.
        </p>
      </main>
      <GlamFooter />
    </div>
  );
}
