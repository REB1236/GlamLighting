import type { ReactNode } from "react";

import "@/glam.css";
import "@/pro.css";

export function AuthLayout({ children, title, text, image = "/assets/glam/brand-masiero.jpg" }: { children: ReactNode; title: string; text: string; image?: string }) {
  return (
    <div className="glam pro-auth">
      <aside aria-label="Espace professionnel" className="pro-auth-visual">
        <img alt="" className="bg" src={image} />
        <a aria-label="GLAM lighting, site public" className="pro-auth-logo" href="/">
          <img alt="GLAM lighting" height="44" src="/assets/glam/logo-on-nuit.png" width="146" />
        </a>
        <div className="pro-auth-visual-copy">
          <p className="pro-kicker">Espace professionnel</p>
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
      </aside>
      <main className="pro-auth-panel" id="contenu">
        {children}
      </main>
    </div>
  );
}
