/**
 * Google Analytics 4 (property "Glam Lighting"). The tag is loaded on the public site only, never in the
 * back-office (/pro), so the team's own visits stay out of the figures.
 * Events: page views (automatic), generate_lead (a request sent from a form), click_phone, click_whatsapp, click_email.
 */
export const GA_ID = "G-HM09XSF7RK";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** Inline bootstrap placed in <head>: loads gtag.js and counts clicks on phone, WhatsApp and e-mail links. */
export const GA_BOOTSTRAP = `(function(){if(location.pathname.indexOf('/pro')===0)return;var id='${GA_ID}';window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments)};window.gtag('js',new Date());window.gtag('config',id);var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+id;document.head.appendChild(s);document.addEventListener('click',function(e){var t=e.target,a=t&&t.closest?t.closest('a[href]'):null;if(!a||location.pathname.indexOf('/pro')===0)return;var h=a.getAttribute('href')||'';var p={link_url:h,page_path:location.pathname};if(h.indexOf('tel:')===0)window.gtag('event','click_phone',p);else if(/wa\\.me|whatsapp\\.com/.test(h))window.gtag('event','click_whatsapp',p);else if(h.indexOf('mailto:')===0)window.gtag('event','click_email',p);},true);})();`;

/** Sends a GA4 event from the page (no effect when the tag is not loaded). */
export function track(name: string, params: Record<string, unknown> = {}) {
  if (typeof window !== "undefined" && typeof window.gtag === "function" && !window.location.pathname.startsWith("/pro")) window.gtag("event", name, params);
}
