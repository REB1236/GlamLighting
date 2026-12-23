/** Person ↔ company links: database side (see company-link.functions.ts). */
import { all, first, ProError, run } from "../pro/db.server";

/** A record that stands for a company: marked "entreprise" or carrying an ICE. */
export const IS_COMPANY = "(k.kind = 'entreprise' OR (k.ice IS NOT NULL AND TRIM(k.ice) != ''))";

export const NAME = "COALESCE(NULLIF(TRIM(COALESCE(k.first_name,'') || ' ' || COALESCE(k.last_name,'')), ''), k.company, 'Contact #' || k.id)";

export const SALES = `(SELECT COUNT(*) FROM sales s WHERE s.contact_id = k.id AND s.status NOT IN ('annulee','transfert')) AS sales_n,
  (SELECT SUM(s.total_ttc) FROM sales s WHERE s.contact_id = k.id AND s.status NOT IN ('annulee','transfert')) AS sales_total,
  (SELECT MAX(s.sold_at) FROM sales s WHERE s.contact_id = k.id AND s.status NOT IN ('annulee','transfert')) AS last_sale`;

export interface LinkedRecord {
  id: number;
  name: string;
  kind: string;
  phone: string | null;
  email: string | null;
  has_ice: number;
  sales_n: number;
  sales_total: number | null;
  last_sale: string | null;
}

/** The company a person is attached to, and the people attached to a company. */
export async function linksOf(contactId: number) {
  const self = await first<{ company_contact_id: number | null }>("SELECT company_contact_id FROM contacts WHERE id = ?", contactId);
  const select = `SELECT k.id, ${NAME} AS name, k.kind, k.phone, CASE WHEN k.email LIKE '%@%monlum%' THEN NULL ELSE k.email END AS email,
    (k.ice IS NOT NULL AND TRIM(k.ice) != '') AS has_ice, ${SALES} FROM contacts k`;
  const [company, people] = await Promise.all([
    self?.company_contact_id ? first<LinkedRecord>(`${select} WHERE k.id = ?`, self.company_contact_id) : Promise.resolve(null),
    all<LinkedRecord>(`${select} WHERE k.company_contact_id = ? AND k.merged_into IS NULL ORDER BY name`, contactId),
  ]);
  const companySales = company
    ? await all<{ id: number; number: string; sold_at: string; total_ttc: number; status: string; customer_name: string | null }>(
        "SELECT id, number, sold_at, total_ttc, status, customer_name FROM sales WHERE contact_id = ? ORDER BY sold_at DESC LIMIT 20",
        company.id,
      )
    : [];
  return { company, companySales, people };
}

/** Attaches a person to a company record (both stay, each invoice keeps its name). */
export async function linkCompany(personId: number, companyId: number) {
  if (personId === companyId) throw new ProError("Une fiche ne peut pas être sa propre société.");
  const [p, c] = await Promise.all([
    first<{ id: number; merged_into: number | null; company: string | null }>("SELECT id, merged_into, company FROM contacts WHERE id = ?", personId),
    first<{ id: number; merged_into: number | null; company_contact_id: number | null; name: string }>(
      `SELECT k.id, k.merged_into, k.company_contact_id, ${NAME} AS name FROM contacts k WHERE k.id = ?`,
      companyId,
    ),
  ]);
  if (!p || !c) throw new ProError("Contact introuvable.", "notfound");
  if (p.merged_into || c.merged_into) throw new ProError("Une de ces fiches a été fusionnée : ouvrez la fiche principale.");
  if (c.company_contact_id) throw new ProError("Cette fiche est elle-même rattachée à une société : choisissez la société.");
  const dependents = await first<{ n: number }>("SELECT COUNT(*) AS n FROM contacts WHERE company_contact_id = ?", personId);
  if (dependents?.n) throw new ProError("Des personnes sont déjà rattachées à cette fiche : c'est une société, elle ne peut pas être rattachée à une autre.");
  await run(
    "UPDATE contacts SET company_contact_id = ?, company = COALESCE(NULLIF(TRIM(company), ''), ?), updated_at = datetime('now') WHERE id = ?",
    companyId,
    c.name,
    personId,
  );
  // One client from now on: if either record is set aside as strategic, both are.
  await run(
    `UPDATE contacts SET strategic = 1, direction_only = 1 WHERE (id = ? OR company_contact_id = ?)
       AND EXISTS (SELECT 1 FROM contacts x WHERE (x.id = ? OR x.company_contact_id = ?) AND x.direction_only = 1)`,
    companyId,
    companyId,
    companyId,
    companyId,
  );
  return { company: c.name };
}

