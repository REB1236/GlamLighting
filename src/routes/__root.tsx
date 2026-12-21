import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import baseCss from "../base.css?url";
import { GlamFooter, GlamHeader } from "../components/glam/chrome";
import { reportHiggsfieldError } from "../lib/higgsfield-error-reporting";
import { siteChromeFn } from "../lib/catalog.functions";
import { SITE_NAME } from "../lib/seo";
import { GA_BOOTSTRAP } from "../lib/analytics";

declare const __HF_DESIGN_INSPECTOR__: boolean;

/** Site-wide head. Each page adds its own title, description, canonical address and social tags (see lib/seo.ts). */
function rootHead() {
  return {
    links: [
      { href: baseCss, rel: "stylesheet" },
      { href: "/assets/glam/favicon.svg", rel: "icon", type: "image/svg+xml" },
    ],
    meta: [
      { charSet: "utf-8" },
      { content: "width=device-width, initial-scale=1, viewport-fit=cover", name: "viewport" },
      { title: SITE_NAME },
      { content: "#0e0d0c", name: "theme-color" },
      { content: "GLAM lighting", name: "author" },
    ],
  };
}

function NotFoundComponent() {
  return (
    <div className="glam">
      <GlamHeader solid />
      <main className="glam-notfound" id="contenu">
        <p className="glam-eyebrow">Erreur 404</p>
        <h1 className="glam-h2">Cette page n'existe pas ou a été déplacée</h1>
        <p>Le lien est peut-être ancien. Cherchez une pièce par son nom ou sa référence, ou repartez d'une marque.</p>
        <form action="/recherche" className="glam-search" method="get" role="search">
          <label htmlFor="nf-q">Rechercher une pièce</label>
          <input id="nf-q" name="q" placeholder="Nom ou référence, ex. Nappe, 94497" type="search" />
          <button type="submit">Chercher</button>
        </form>
        <nav aria-label="Pages principales" className="glam-notfound-links">
          <a href="/">Accueil</a>
          <a href="/marques">Toutes les marques</a>
          <a href="/journal">Journal</a>
          <a href="/contact">Contact et rendez-vous</a>
        </nav>
      </main>
      <GlamFooter />
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportHiggsfieldError(error as Error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="glam">
      <main className="glam-notfound" id="contenu">
        <p className="glam-eyebrow">Erreur</p>
        <h1 className="glam-h2">Cette page n'a pas pu s'afficher</h1>
        <p>Un problème est survenu. Réessayez dans un instant ou revenez à l'accueil.</p>
        <div className="glam-notfound-links">
          <button
            className="glam-cta-hero"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            type="button"
          >
            Réessayer
          </button>
          <a href="/">Retour à l'accueil</a>
        </div>
      </main>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // Read the committed page metadata at build time (no runtime fetch).
  head: rootHead,
  loader: () => siteChromeFn(),
  staleTime: 5 * 60_000,
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      {/* Marketplace apps are permanently dark: data-theme is pinned on <html>
          above. Do not add quanta's bootstrapScript/ThemeController, a theme
          toggle, or a light mode. */}
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: GA_BOOTSTRAP }} />
      </head>
      <body>
        <a className="skip-link" href="#contenu">Aller au contenu</a>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    if (!__HF_DESIGN_INSPECTOR__) {
      return;
    }

    void import("../module/design-inspector/runtime")
      .then(({ installHiggsfieldDesignInspector }) => {
        installHiggsfieldDesignInspector();
      })
      .catch((error) => {
        reportHiggsfieldError(
          error instanceof Error ? error : new Error("Failed to load design inspector"),
          {
            boundary: "higgsfield_design_inspector_import",
          },
        );
      });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
