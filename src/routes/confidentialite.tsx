import { createFileRoute } from "@tanstack/react-router";

import { GlamFooter, GlamHeader } from "@/components/glam/chrome";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/confidentialite")({
  head: () =>
    seo({
      description: "Comment GLAM lighting utilise les données envoyées par le site (rendez-vous, devis, newsletter, espace pro) et comment exercer vos droits (loi 09-08).",
      path: "/confidentialite",
      title: "Politique de confidentialité | GLAM lighting",
    }),
  component: Privacy,
});

function Privacy() {
  return (
    <div className="glam">
      <GlamHeader solid />
      <main className="glam-page glam-legal" id="contenu">
        <nav aria-label="Fil d'Ariane" className="glam-crumbs glam-crumbs-ink">
          <a href="/">Accueil</a> / Confidentialité
        </nav>
        <h1 className="glam-h2">Politique de confidentialité</h1>
        <p>
          GLAM lighting SARL, 20 rue du 16 Novembre, Agdal, Rabat, est responsable des données collectées sur glamlighting.ma. Elles sont traitées conformément à la loi n° 09-08 relative à la protection des personnes physiques à l'égard du traitement des données à caractère personnel.
        </p>

        <h2>Quelles données, pour quoi faire</h2>
        <ul>
          <li>
            <strong>Demandes de rendez-vous, de devis ou de renseignement</strong> : nom, téléphone, e-mail, ville, profil, date souhaitée et message. Elles servent uniquement à vous répondre, à organiser le rendez-vous et à assurer le suivi de votre demande.
          </li>
          <li>
            <strong>Newsletter du journal</strong> : votre e-mail, pour vous envoyer les nouveaux articles. Chaque envoi contient un lien de désinscription.
          </li>
          <li>
            <strong>Espace professionnel</strong> : les informations de votre compte et de votre société, pour gérer vos projets, devis et commandes.
          </li>
        </ul>
        <p>Les données ne sont ni vendues ni cédées. Elles sont accessibles à l'équipe GLAM lighting qui traite votre demande.</p>

        <h2>Prestataires</h2>
        <p>
          Le site est hébergé par Vercel Inc. (États-Unis) ; la base de données est fournie par Turso, via Vercel. Les e-mails de confirmation et la newsletter peuvent être envoyés par Brevo. Ces prestataires traitent les données pour le compte de GLAM lighting.
        </p>

        <h2>Durée de conservation</h2>
        <p>
          Les demandes et les fiches de contact sont conservées le temps de la relation commerciale, puis au plus trois ans après le dernier contact. Vous pouvez demander leur suppression à tout moment.
        </p>

        <h2>Cookies et mesure d'audience</h2>
        <p>
          Le site public n'utilise pas de cookie publicitaire. Il utilise Google Analytics 4 pour mesurer sa fréquentation (pages consultées, source de la visite, demandes envoyées, clics sur le téléphone, WhatsApp ou l'e-mail) : ce service dépose des cookies de mesure d'audience, et les données sont traitées par Google. Vous pouvez les refuser en bloquant les cookies dans votre navigateur ou avec le module de désactivation de Google Analytics. Un cookie de session est déposé uniquement lorsque vous vous connectez à l'espace professionnel, qui n'est pas mesuré. La lecture des articles du journal est en outre comptée de façon anonyme, sans cookie.
        </p>

        <h2>Vos droits</h2>
        <p>
          Vous pouvez demander l'accès à vos données, leur rectification ou leur suppression, et vous opposer à leur utilisation, en écrivant à <a href="mailto:contact@glamlighting.ma">contact@glamlighting.ma</a> ou au showroom. Vous pouvez aussi saisir la Commission nationale de contrôle de la protection des données à caractère personnel (CNDP).
        </p>
      </main>
      <GlamFooter />
    </div>
  );
}
