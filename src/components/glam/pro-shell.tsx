import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import { logoutFn } from "@/lib/pro/auth.functions";
import { isStaff, ROLE_LABEL } from "@/lib/pro/perms";

import { entryFor, menuFor, tabsFor, type MenuEntry } from "./admin-nav";

import { whatsappLink } from "./pro-ui";

export interface Me {
  user: { id: number; first_name: string; last_name: string; email: string; role: string; job_title: string | null };
  company: { name: string; tier: string; tier_name: string | null } | null;
  advisor: { name: string; title: string | null; email: string | null; phone: string | null; whatsapp: string | null } | null;
  unread: number;
}

const NAV: [string, string][] = [
  ["/pro", "Tableau de bord"],
  ["/pro/projets", "Projets"],
  ["/pro/catalogue", "Catalogue pro"],
  ["/pro/favoris", "Favoris"],
  ["/pro/bibliotheque", "Bibliothèque technique"],
  ["/pro/devis", "Devis"],
  ["/pro/commandes", "Commandes"],
  ["/pro/services", "Services"],
  ["/pro/conditions", "Conditions"],
];


function isActive(path: string, href: string) {
  if (href === "/pro" || href === "/pro/admin") return path === href || path === `${href}/`;
  return path === href || path.startsWith(`${href}/`);
}

function entryTab(path: string, tabs: [string, string][]) {
  const p = path.replace(/\/$/, "");
  let best = "";
  for (const [href] of tabs) if ((p === href || p.startsWith(`${href}/`)) && href.length > best.length) best = href;
  return best;
}

export function ProShell({ me, children }: { me: Me; children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const staff = isStaff(me.user.role);
  const entry = staff ? entryFor(path) : null;
  const entryTabs = entry ? tabsFor(me.user.role, entry).map((t): [string, string] => [t.href, t.label]) : [];
  const tabs = entryTabs.length > 1 ? entryTabs : null;
  const menu = staff ? menuFor(me.user.role) : { later: [], main: [] };
  const wa = whatsappLink(me.advisor?.whatsapp, `Bonjour ${me.advisor?.name ?? ""}, `);

  async function logout() {
    await logoutFn();
    await router.navigate({ to: "/pro/connexion" });
  }

  const menuLink = (m: MenuEntry) => (
    <Link activeOptions={{ exact: true }} aria-current={entry === m ? "page" : undefined} className="pro-nav-entry" key={m.label} to={tabsFor(me.user.role, m)[0].href}>
      <span>{m.label}</span>
      <small>{m.sub}</small>
    </Link>
  );

  const nav = (
    <>
      {staff ? (
        <nav aria-label="Administration" className="pro-nav pro-nav-admin pro-nav-staff">
          {menu.main.map(menuLink)}
          <Link aria-current={isActive(path, "/pro/notifications") ? "page" : undefined} className="pro-nav-entry" to="/pro/notifications">
            <span>
              Notifications {me.unread ? <span className="pro-nav-count">{me.unread}</span> : null}
            </span>
          </Link>
          {menu.later.length ? (
            <details className="pro-nav-later" key={entry?.later ? "open" : "closed"} open={entry?.later}>
              <summary>Autres modules ({menu.later.length})</summary>
              {menu.later.map(menuLink)}
            </details>
          ) : null}
        </nav>
      ) : (
        <nav aria-label="Espace professionnel" className="pro-nav">
          {NAV.map(([href, label]) => (
            <Link activeOptions={{ exact: href === "/pro" }} aria-current={isActive(path, href) ? "page" : undefined} key={href} to={href}>
              {label}
            </Link>
          ))}
          <Link aria-current={isActive(path, "/pro/notifications") ? "page" : undefined} to="/pro/notifications">
            Notifications {me.unread ? <span className="pro-nav-count">{me.unread}</span> : null}
          </Link>
        </nav>
      )}
      {me.advisor ? (
        <div className="pro-advisor">
          <p className="pro-nav-title">Votre conseiller</p>
          <p className="pro-advisor-name">{me.advisor.name}</p>
          {me.advisor.title ? <p className="pro-advisor-title">{me.advisor.title}</p> : null}
          <div className="pro-advisor-links">
            {wa ? (
              <a href={wa} rel="noreferrer" target="_blank">
                WhatsApp
              </a>
            ) : null}
            {me.advisor.phone ? <a href={`tel:${me.advisor.phone.replace(/\s/g, "")}`}>Appeler</a> : null}
            {me.advisor.email ? <a href={`mailto:${me.advisor.email}`}>E-mail</a> : null}
          </div>
        </div>
      ) : null}
      <div className="pro-account">
        <Link className="pro-account-name" to="/pro/profil">
          {me.user.first_name} {me.user.last_name}
          <span>{staff ? ROLE_LABEL[me.user.role as keyof typeof ROLE_LABEL] : me.company?.name}</span>
        </Link>
        {me.company?.tier_name ? <span className={`pro-tier pro-tier-${me.company.tier}`}>{me.company.tier_name}</span> : null}
        <div className="pro-account-links">
          <a href="/">Site public</a>
          <button onClick={logout} type="button">
            Se déconnecter
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="glam pro">
      <aside className="pro-side">
        <Link aria-label="Espace pro GLAM lighting" className="pro-brand" to={staff ? "/pro/admin" : "/pro"}>
          <img alt="GLAM lighting" height="40" src="/assets/glam/logo-on-nuit.png" width="132" />
          <span>{staff ? "Administration & Management" : "Espace professionnel"}</span>
        </Link>
        <div className="pro-side-scroll">{nav}</div>
      </aside>

      <div className="pro-topbar">
        <Link aria-label="Espace pro GLAM lighting" className="pro-brand" to="/pro">
          <img alt="GLAM lighting" height="34" src="/assets/glam/logo-on-nuit.png" width="112" />
        </Link>
        <Link aria-label={`Notifications, ${me.unread} non lues`} className="pro-topbar-notes" to="/pro/notifications">
          Alertes{me.unread ? <span className="pro-nav-count">{me.unread}</span> : null}
        </Link>
        <button aria-expanded={open} className="pro-menu-btn" onClick={() => setOpen((v) => !v)} type="button">
          {open ? "Fermer" : "Menu"}
        </button>
      </div>
      {open ? <div className="pro-drawer">{nav}</div> : null}

      <main className="pro-main" id="contenu">
        {tabs ? (
          <nav aria-label={entry?.label} className="pro-tabs">
            {tabs.map(([href, label]) => (
              <Link activeOptions={{ exact: true }} aria-current={entryTab(path, tabs) === href ? "page" : undefined} key={href} to={href}>
                {label}
              </Link>
            ))}
          </nav>
        ) : null}
        {children}
      </main>
    </div>
  );
}
