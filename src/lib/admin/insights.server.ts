import { products } from "../catalog.server";
import { all, first } from "../pro/db.server";
import { seesCosts } from "../pro/perms";
import { dueSql } from "./finance.server";

export interface Insight {
  key: string;
  tone: "alert" | "watch" | "idea";
  title: string;
  body: string;
  link?: string;
  linkLabel?: string;
  rows?: { label: string; value: string; href?: string }[];
}

const money = (n: number) => `${Math.round(n).toLocaleString("fr-FR").replace(/ /g, " ")} MAD`;

/** Analyses computed from the data entered in the back-office. Nothing here is estimated from outside sources. */
export async function computeInsights(role: string): Promise<Insight[]> {
  const out: Insight[] = [];
  const costs = seesCosts(role);

  // 1. Restocking: low stock, with the pace of sales over 90 days.
  const low = await all<{ id: number; label: string; qty: number; min_qty: number; sold90: number | null }>(
    `SELECT i.id, i.label, i.qty, i.min_qty, (SELECT -SUM(m.delta) FROM stock_moves m WHERE m.item_id = i.id AND m.kind = 'vente' AND m.created_at >= datetime('now','-90 days')) AS sold90
     FROM stock_items i WHERE i.min_qty IS NOT NULL AND i.qty <= i.min_qty ORDER BY i.qty, i.label LIMIT 15`,
  );
  if (low.length)
    out.push({
      body: "Ces articles sont au niveau de leur seuil d'alerte ou en dessous. La quantité proposée couvre deux mois de ventes au rythme des 90 derniers jours, et au minimum le double du seuil.",
      key: "restock",
      link: "/pro/admin/achats/nouveau",
      linkLabel: "Préparer un achat",
      rows: low.map((l) => {
        const pace = (l.sold90 ?? 0) / 90;
        const suggest = Math.max(l.min_qty * 2 - l.qty, Math.ceil(pace * 60) - l.qty, 1);
        return { href: `/pro/admin/stocks/${l.id}`, label: l.label, value: `${l.qty} en stock · commander ${suggest}` };
      }),
      title: `${low.length} article(s) à réapprovisionner`,
      tone: "alert",
    });

  // 2. Dormant stock: pieces with no sale for 180 days.
  const dormant = await all<{ id: number; label: string; qty: number; unit_cost: number | null; last_sale: string | null }>(
    `SELECT i.id, i.label, i.qty, i.unit_cost, (SELECT MAX(m.created_at) FROM stock_moves m WHERE m.item_id = i.id AND m.kind = 'vente') AS last_sale
     FROM stock_items i WHERE i.qty > 0 AND i.created_at < datetime('now','-90 days')
       AND NOT EXISTS (SELECT 1 FROM stock_moves m WHERE m.item_id = i.id AND m.kind = 'vente' AND m.created_at >= datetime('now','-180 days'))
     ORDER BY i.qty * COALESCE(i.unit_cost, 0) DESC, i.qty DESC LIMIT 200`,
  );
  if (dormant.length) {
    const value = dormant.reduce((a, d) => a + d.qty * (d.unit_cost ?? 0), 0);
    out.push({
      body: `Aucune vente depuis six mois sur ces articles${costs && value ? `, soit environ ${money(value)} immobilisés au prix d'achat` : ""}. Pistes : vitrine, offre réservée aux clients pros, retour fournisseur, ou mise en avant sur la page d'accueil.`,
      key: "dormant",
      link: "/pro/admin/stocks?filter=instock",
      linkLabel: "Voir l'inventaire",
      rows: dormant.slice(0, 10).map((d) => ({
        href: `/pro/admin/stocks/${d.id}`,
        label: d.label,
        value: `${d.qty} pièce(s)${costs && d.unit_cost ? ` · ${money(d.qty * d.unit_cost)}` : ""}`,
      })),
      title: `${dormant.length} article(s) sans vente depuis 6 mois`,
      tone: "watch",
    });
  }

  // 3. Best sellers over 90 days.
  const best = await all<{ label: string; qty: number; ttc: number; product_id: number | null }>(
    `SELECT l.label, l.product_id, SUM(l.qty) AS qty, SUM(l.qty * l.unit_price) AS ttc FROM sale_lines l JOIN sales s ON s.id = l.sale_id
     WHERE s.status NOT IN ('annulee','transfert') AND s.sold_at >= date('now','-90 days') GROUP BY l.label ORDER BY ttc DESC LIMIT 8`,
  );
  if (best.length)
    out.push({
      body: "Les références qui rapportent le plus sur les trois derniers mois. Vérifiez qu'elles restent en stock et qu'elles sont visibles sur le site.",
      key: "best",
      rows: best.map((b) => {
        const p = b.product_id ? products.find((x) => x.id === b.product_id) : null;
        return { href: p ? `/produit/${p.slug}` : undefined, label: b.label, value: `${b.qty} vendue(s) · ${money(b.ttc)}` };
      }),
      title: "Meilleures ventes des 90 derniers jours",
      tone: "idea",
    });

  // 4. Quotes waiting.
  const [toSend, toChase] = await Promise.all([
    all<{ id: number; number: string; company: string; created_at: string }>(
      `SELECT q.id, q.number, c.name AS company, q.created_at FROM quotes q JOIN companies c ON c.id = q.company_id
       WHERE q.status IN ('envoyee','en_etude') AND q.created_at < datetime('now','-2 days') ORDER BY q.created_at LIMIT 10`,
    ),
    all<{ id: number; number: string; company: string; updated_at: string }>(
      `SELECT q.id, q.number, c.name AS company, q.updated_at FROM quotes q JOIN companies c ON c.id = q.company_id
       WHERE q.status = 'devis_envoye' AND q.updated_at < datetime('now','-7 days') ORDER BY q.updated_at LIMIT 10`,
    ),
  ]);
  if (toSend.length)
    out.push({
      body: "Ces demandes de devis attendent une réponse depuis plus de 48 heures.",
      key: "quotes-send",
      link: "/pro/admin/devis",
      linkLabel: "Ouvrir les devis",
      rows: toSend.map((q) => ({ href: `/pro/admin/devis/${q.id}`, label: `${q.number} · ${q.company}`, value: q.created_at.slice(0, 10) })),
      title: `${toSend.length} demande(s) de devis à traiter`,
      tone: "alert",
    });
  if (toChase.length)
    out.push({
      body: "Devis envoyés depuis plus d'une semaine sans réponse du client. Une relance par WhatsApp ou par téléphone est le bon moment.",
      key: "quotes-chase",
      rows: toChase.map((q) => ({ href: `/pro/admin/devis/${q.id}`, label: `${q.number} · ${q.company}`, value: `envoyé le ${q.updated_at.slice(0, 10)}` })),
      title: `${toChase.length} devis à relancer`,
      tone: "watch",
    });

  // 5. CRM follow-ups overdue.
  const overdue = await all<{ contact_id: number; body: string; due_at: string; name: string | null }>(
    `SELECT n.contact_id, n.body, n.due_at, COALESCE(NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), c.company) AS name
     FROM contact_notes n JOIN contacts c ON c.id = n.contact_id WHERE n.done = 0 AND n.due_at < date('now') ORDER BY n.due_at LIMIT 10`,
  );
  if (overdue.length)
    out.push({
      body: "Relances prévues dont la date est passée.",
      key: "followups",
      link: "/pro/admin/relances",
      linkLabel: "Toutes les relances",
      rows: overdue.map((o) => ({ href: `/pro/admin/crm/${o.contact_id}`, label: `${o.name ?? "Contact"} · ${o.body.slice(0, 60)}`, value: o.due_at })),
      title: `${overdue.length} relance(s) en retard`,
      tone: "alert",
    });

  // 6. Clients without a purchase for a year.
  const sleeping = await all<{ id: number; name: string | null; last: string; total: number }>(
    `SELECT c.id, COALESCE(NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), c.company) AS name, MAX(s.sold_at) AS last, SUM(s.total_ttc) AS total
     FROM contacts c JOIN sales s ON s.contact_id = c.id AND s.status NOT IN ('annulee','transfert') GROUP BY c.id HAVING MAX(s.sold_at) < date('now','-365 days') ORDER BY total DESC LIMIT 10`,
  );
  if (sleeping.length)
    out.push({
      body: "Clients qui ont acheté chez GLAM mais plus depuis un an, classés par montant dépensé. Une invitation au showroom pour une nouveauté peut les faire revenir.",
      key: "sleeping",
      rows: sleeping.map((s) => ({ href: `/pro/admin/crm/${s.id}`, label: s.name ?? "Client", value: `dernier achat ${s.last} · ${money(s.total)}` })),
      title: `${sleeping.length} client(s) à réactiver`,
      tone: "idea",
    });

  // 7. Money still to collect.
  const due = await first<{ n: number; v: number | null }>(`SELECT COUNT(*) AS n, SUM(${dueSql()}) AS v FROM sales WHERE ${dueSql()} > 0`);
  if (due?.n)
    out.push({
      body: "Ventes avec un acompte ou un paiement différé, qui restent à encaisser.",
      key: "due",
      link: "/pro/admin/pilotage",
      linkLabel: "Voir les ventes",
      title: `${money(due.v ?? 0)} à encaisser sur ${due.n} vente(s)`,
      tone: "watch",
    });

  // 8. Margin by brand (cost known), 90 days.
  if (costs) {
    const margins = await all<{ brand: string | null; ttc: number; cost: number }>(
      `SELECT COALESCE(l.brand,'Sans marque') AS brand, SUM(l.qty * l.unit_price) AS ttc, SUM(l.qty * l.unit_cost) AS cost
       FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.status NOT IN ('annulee','transfert') AND l.unit_cost IS NOT NULL AND s.sold_at >= date('now','-90 days')
       GROUP BY 1 HAVING ttc > 0 ORDER BY ttc DESC`,
    );
    if (margins.length)
      out.push({
        body: "Marge brute hors taxes par marque sur 90 jours, calculée sur les ventes dont le prix d'achat est connu.",
        key: "margins",
        link: "/pro/admin/finance",
        linkLabel: "Rentabilité détaillée",
        rows: margins.map((m) => {
          const ht = m.ttc / 1.2;
          return { label: m.brand ?? "", value: `${Math.round(((ht - m.cost) / ht) * 100)} % · ${money(ht - m.cost)}` };
        }),
        title: "Marge par marque",
        tone: "idea",
      });
    const noCost = await first<{ n: number }>("SELECT COUNT(*) AS n FROM stock_items WHERE qty > 0 AND unit_cost IS NULL");
    if (noCost?.n)
      out.push({
        body: "Sans prix d'achat, la marge et la valeur du stock de ces articles ne peuvent pas être calculées. Complétez-les dans l'inventaire ou par un import Excel.",
        key: "nocost",
        link: "/pro/admin/stocks",
        linkLabel: "Compléter l'inventaire",
        title: `${noCost.n} article(s) en stock sans prix d'achat`,
        tone: "watch",
      });
  }

  // 9. Product pages to improve.
  const thin = products.filter((p) => !p.desc.length || p.desc.join(" ").length < 80).length;
  if (thin)
    out.push({
      body: "Des descriptions plus complètes aident le référencement Google et rassurent les clients qui découvrent les produits en ligne.",
      key: "seo",
      link: "/pro/admin/seo",
      linkLabel: "Voir le référencement",
      title: `${thin} fiche(s) produit avec une description courte`,
      tone: "idea",
    });

  return out;
}

/** A compact, anonymous summary of the business for the AI assistant: no names, e-mails or phone numbers. */
export async function businessSnapshot(role: string) {
  const costs = seesCosts(role);
  const [months, brandsRows, stock, quotes, contacts, expenses] = await Promise.all([
    all<{ month: string; n: number; ttc: number }>(
      "SELECT substr(sold_at,1,7) AS month, COUNT(*) AS n, SUM(total_ttc) AS ttc FROM sales WHERE status NOT IN ('annulee','transfert') AND sold_at >= date('now','start of month','-11 months') GROUP BY 1 ORDER BY 1",
    ),
    all<{ brand: string | null; qty: number; ttc: number; cost: number | null }>(
      `SELECT COALESCE(l.brand,'Sans marque') AS brand, SUM(l.qty) AS qty, SUM(l.qty*l.unit_price) AS ttc, SUM(CASE WHEN l.unit_cost IS NOT NULL THEN l.qty*l.unit_cost END) AS cost
       FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.status NOT IN ('annulee','transfert') AND s.sold_at >= date('now','-365 days') GROUP BY 1 ORDER BY ttc DESC LIMIT 15`,
    ),
    all<{ brand: string | null; items: number; pieces: number; value: number | null; low: number }>(
      `SELECT COALESCE(brand,'Sans marque') AS brand, COUNT(*) AS items, SUM(CASE WHEN qty > 0 THEN qty ELSE 0 END) AS pieces,
              SUM(CASE WHEN qty > 0 THEN qty * unit_cost END) AS value, SUM(CASE WHEN min_qty IS NOT NULL AND qty <= min_qty THEN 1 ELSE 0 END) AS low
       FROM stock_items GROUP BY 1 ORDER BY pieces DESC LIMIT 15`,
    ),
    all<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM quotes GROUP BY status"),
    all<{ kind: string; status: string; source: string | null; n: number }>("SELECT kind, status, source, COUNT(*) AS n FROM contacts WHERE merged_into IS NULL GROUP BY 1,2,3"),
    costs ? all<{ category: string; v: number }>("SELECT category, SUM(amount) AS v FROM expenses WHERE spent_at >= date('now','-365 days') GROUP BY 1") : Promise.resolve([]),
  ]);
  return {
    catalogue: { brands: [...new Set(products.map((p) => p.brand))], products: products.length },
    contacts,
    expenses12m: expenses,
    quotes,
    salesByBrand12m: brandsRows.map((b) => ({ ...b, cost: costs ? b.cost : undefined })),
    salesByMonth: months,
    stockByBrand: stock.map((s) => ({ ...s, value: costs ? s.value : undefined })),
    today: new Date().toISOString().slice(0, 10),
  };
}
