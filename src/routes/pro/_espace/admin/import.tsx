import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { z } from "zod";

import { downloadXlsx } from "@/components/glam/admin-ui";
import { Notice, PageHead } from "@/components/glam/pro-ui";
import { importFn } from "@/lib/admin/import.functions";
import { can } from "@/lib/pro/perms";

type Kind = "stock" | "ventes" | "contacts" | "fournisseurs" | "depenses";

export const Route = createFileRoute("/pro/_espace/admin/import")({
  validateSearch: z.object({ type: z.enum(["stock", "ventes", "contacts", "fournisseurs", "depenses"]).optional().catch(undefined) }),
  head: () => ({ meta: [{ title: "Import Excel · Administration | GLAM lighting" }] }),
  component: ImportPage,
});

interface FieldDef {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
}

const FIELDS: Record<Kind, { title: string; area: "stocks" | "commandes" | "crm" | "finance"; back: string; fields: FieldDef[]; help: string }> = {
  contacts: {
    area: "crm",
    back: "/pro/admin/crm",
    fields: [
      { aliases: ["prenom", "first name", "firstname"], key: "first_name", label: "Prénom" },
      { aliases: ["nom", "last name", "lastname", "nom de famille", "client"], key: "last_name", label: "Nom" },
      { aliases: ["societe", "entreprise", "cabinet", "company", "raison sociale"], key: "company", label: "Société" },
      { aliases: ["email", "e-mail", "mail", "courriel"], key: "email", label: "E-mail" },
      { aliases: ["telephone", "tel", "gsm", "mobile", "portable", "phone", "whatsapp"], key: "phone", label: "Téléphone" },
      { aliases: ["ville", "city"], key: "city", label: "Ville" },
      { aliases: ["type", "categorie", "profil", "metier"], key: "kind", label: "Type (architecte, particulier…)" },
      { aliases: ["source", "origine", "provenance"], key: "source", label: "Source" },
      { aliases: ["statut", "status"], key: "status", label: "Statut" },
      { aliases: ["notes", "note", "commentaire", "remarque"], key: "notes", label: "Notes" },
    ],
    help: "Une ligne par contact. Les doublons (même e-mail ou même téléphone) sont complétés, pas recréés.",
    title: "Contacts et prospects",
  },
  depenses: {
    area: "finance",
    back: "/pro/admin/depenses",
    fields: [
      { aliases: ["date", "date depense", "jour"], key: "spent_at", label: "Date", required: true },
      { aliases: ["categorie", "poste", "type", "nature"], key: "category", label: "Catégorie" },
      { aliases: ["libelle", "designation", "description", "objet"], key: "label", label: "Libellé" },
      { aliases: ["montant", "total", "amount", "somme", "ttc"], key: "amount", label: "Montant", required: true },
      { aliases: ["notes", "commentaire"], key: "notes", label: "Notes" },
    ],
    help: "Une ligne par dépense. Dates au format 25/11/2026 ou 2026-11-25.",
    title: "Dépenses",
  },
  fournisseurs: {
    area: "stocks",
    back: "/pro/admin/fournisseurs",
    fields: [
      { aliases: ["nom", "fournisseur", "raison sociale", "name"], key: "name", label: "Nom", required: true },
      { aliases: ["marques", "marque", "brands"], key: "brands", label: "Marques" },
      { aliases: ["contact", "interlocuteur"], key: "contact_name", label: "Contact" },
      { aliases: ["email", "e-mail", "mail"], key: "email", label: "E-mail" },
      { aliases: ["telephone", "tel", "phone"], key: "phone", label: "Téléphone" },
      { aliases: ["pays", "country"], key: "country", label: "Pays" },
      { aliases: ["devise", "monnaie", "currency"], key: "currency", label: "Devise" },
      { aliases: ["conditions", "paiement", "conditions de paiement"], key: "payment_terms", label: "Conditions de paiement" },
      { aliases: ["delai", "delais", "lead time"], key: "lead_time", label: "Délai" },
    ],
    help: "Une ligne par fournisseur.",
    title: "Fournisseurs",
  },
  stock: {
    area: "stocks",
    back: "/pro/admin/stocks",
    fields: [
      { aliases: ["reference", "ref", "ref.", "code", "code article", "sku", "article"], key: "ref", label: "Référence" },
      { aliases: ["designation", "libelle", "nom", "produit", "description"], key: "label", label: "Désignation" },
      { aliases: ["marque", "fabricant", "brand"], key: "brand", label: "Marque" },
      { aliases: ["quantite", "qte", "qty", "stock", "quantite en stock", "nombre"], key: "qty", label: "Quantité" },
      { aliases: ["prix d'achat", "prix achat", "cout", "cout unitaire", "pa", "prix de revient"], key: "unit_cost", label: "Prix d'achat unitaire" },
      { aliases: ["prix de vente", "prix vente", "pv", "prix", "prix ttc", "prix public"], key: "sale_price", label: "Prix de vente TTC" },
      { aliases: ["emplacement", "lieu", "rayon", "depot", "location"], key: "location", label: "Emplacement" },
      { aliases: ["seuil", "stock mini", "minimum", "seuil d'alerte", "stock minimum"], key: "min_qty", label: "Seuil d'alerte" },
    ],
    help: "Une ligne par article. Les références du catalogue GLAM sont reconnues et liées à leur fiche produit.",
    title: "Inventaire",
  },
  ventes: {
    area: "commandes",
    back: "/pro/admin/ventes",
    fields: [
      { aliases: ["date", "date de vente", "date vente", "jour"], key: "sold_at", label: "Date", required: true },
      { aliases: ["ticket", "n° ticket", "numero", "n°", "facture", "n° facture", "bon"], key: "number", label: "N° de ticket / facture" },
      { aliases: ["client", "nom client", "acheteur"], key: "customer_name", label: "Client" },
      { aliases: ["reference", "ref", "code", "code article", "sku"], key: "ref", label: "Référence" },
      { aliases: ["designation", "libelle", "produit", "article", "description"], key: "label", label: "Désignation" },
      { aliases: ["marque", "brand"], key: "brand", label: "Marque" },
      { aliases: ["quantite", "qte", "qty", "nombre"], key: "qty", label: "Quantité" },
      { aliases: ["prix unitaire", "pu", "prix", "prix ttc", "pu ttc"], key: "unit_price", label: "Prix unitaire TTC" },
      { aliases: ["total", "montant", "total ligne", "montant ttc", "total ttc"], key: "line_total", label: "Total de la ligne TTC" },
      { aliases: ["paiement", "mode de paiement", "reglement"], key: "payment", label: "Paiement" },
    ],
    help: "Une ligne par article vendu. Les lignes qui ont le même n° de ticket (ou, sans n°, la même date et le même client) forment une seule vente.",
    title: "Ventes",
  },
};

function norm(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}

function guess(header: string, fields: FieldDef[]) {
  const h = norm(header);
  for (const f of fields) if (f.aliases.some((a) => norm(a) === h) || norm(f.label) === h) return f.key;
  for (const f of fields) if (f.aliases.some((a) => h.includes(norm(a)) && norm(a).length > 3)) return f.key;
  return "";
}

function parseCsv(text: string) {
  const sep = (text.split("\n")[0].match(/;/g)?.length ?? 0) >= (text.split("\n")[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function cellText(v: unknown) {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

function ImportPage() {
  const s = Route.useSearch();
  const { me } = Route.useRouteContext();
  const [kind, setKind] = useState<Kind>(s.type ?? "stock");
  const def = FIELDS[kind];
  const allowed = can(me.user.role, def.area, "edit");
  const [table, setTable] = useState<{ headers: string[]; rows: string[][]; name: string } | null>(null);
  const [map, setMap] = useState<Record<number, string>>({});
  const [mode, setMode] = useState<"replace" | "add">("replace");
  const [touchStock, setTouchStock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; updated: number; errors: { row: number; message: string }[] } | null>(null);

  const mapped = useMemo(() => new Set(Object.values(map).filter(Boolean)), [map]);
  const missing = def.fields.filter((f) => f.required && !mapped.has(f.key));
  const needsOne = kind === "stock" ? !mapped.has("ref") && !mapped.has("label") : kind === "contacts" ? !["first_name", "last_name", "company"].some((k) => mapped.has(k)) : false;

  async function onFile(file: File) {
    setError(null);
    setResult(null);
    try {
      let grid: string[][];
      if (/\.csv$/i.test(file.name) || file.type === "text/csv") {
        grid = parseCsv(await file.text());
      } else if (/\.xlsx$/i.test(file.name)) {
        const { default: readXlsxFile } = await import("read-excel-file/browser");
        const sheets = await readXlsxFile(file);
        grid = (sheets[0]?.data ?? []).map((r) => r.map(cellText));
      } else {
        setError("Formats acceptés : Excel (.xlsx) ou CSV. Pour un ancien fichier .xls, ouvrez-le dans Excel et enregistrez-le en .xlsx.");
        return;
      }
      grid = grid.filter((r) => r.some((c) => c.trim()));
      // The header row is the first row with at least two filled cells.
      const hi = grid.findIndex((r) => r.filter((c) => c.trim()).length >= 2);
      if (hi < 0 || grid.length < hi + 2) {
        setError("Le fichier ne contient pas de tableau lisible (une ligne de titres puis des lignes de données).");
        return;
      }
      const headers = grid[hi].map((h) => h.trim());
      const rows = grid.slice(hi + 1);
      setTable({ headers, name: file.name, rows });
      const m: Record<number, string> = {};
      const used = new Set<string>();
      headers.forEach((h, i) => {
        const g = guess(h, def.fields);
        if (g && !used.has(g)) {
          m[i] = g;
          used.add(g);
        }
      });
      setMap(m);
    } catch (e) {
      setError(e instanceof Error ? `Lecture impossible : ${e.message}` : "Lecture impossible.");
    }
  }

  async function run() {
    if (!table) return;
    setBusy(true);
    setError(null);
    const objects = table.rows.map((r) => {
      const o: Record<string, string> = {};
      for (const [i, k] of Object.entries(map)) if (k) o[k] = (r[Number(i)] ?? "").slice(0, 2000);
      return o;
    });
    const total = { created: 0, errors: [] as { row: number; message: string }[], updated: 0 };
    // Sales are grouped by ticket on the server, so they go in one call (up to 2 000 lines).
    const size = kind === "ventes" ? 2000 : 500;
    try {
      for (let i = 0; i < objects.length; i += size) {
        setProgress(`${Math.min(i + size, objects.length)} / ${objects.length}`);
        const r = await importFn({ data: { mode, rows: objects.slice(i, i + size), touchStock, type: kind } });
        total.created += r.created;
        total.updated += r.updated;
        total.errors.push(...r.errors.map((e) => ({ ...e, row: e.row + i })));
      }
      setResult(total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import interrompu.");
      setResult(total);
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  return (
    <>
      <PageHead kicker="Import Excel" lead="Reprenez vos fichiers existants : choisissez ce que vous importez, déposez le fichier, vérifiez les colonnes, validez." title="Importer un fichier" />
      <div className="pro-chips" style={{ marginBottom: "1rem" }}>
        {(Object.keys(FIELDS) as Kind[])
          .filter((k) => can(me.user.role, FIELDS[k].area, "edit"))
          .map((k) => (
            <button
              aria-pressed={kind === k}
              key={k}
              onClick={() => {
                setKind(k);
                setTable(null);
                setResult(null);
                setMap({});
              }}
              type="button"
            >
              {FIELDS[k].title}
            </button>
          ))}
      </div>
      {!allowed ? <Notice tone="error">Votre accès ne permet pas d'importer dans cette rubrique.</Notice> : null}
      <section className="pro-panel">
        <h2 className="pro-h2">1. Le fichier</h2>
        <p className="pro-muted">{def.help}</p>
        <div className="ax-filters">
          <input accept=".xlsx,.csv" aria-label="Fichier Excel ou CSV" disabled={!allowed} onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} type="file" />
          <button
            className="pro-btn-line"
            onClick={() => downloadXlsx([Object.fromEntries(def.fields.map((f) => [f.label, ""]))], `modele-${kind}.xlsx`)}
            type="button"
          >
            Télécharger un modèle
          </button>
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
      </section>

      {table ? (
        <section className="pro-panel">
          <h2 className="pro-h2">2. Les colonnes</h2>
          <p className="pro-muted">
            {table.name} : {table.rows.length} ligne(s). Vérifiez à quoi correspond chaque colonne ; laissez « Ignorer » pour celles qui ne servent pas.
          </p>
          <div className="pro-table-wrap">
            <table className="pro-table ax-map">
              <thead>
                <tr>
                  {table.headers.map((h, i) => (
                    <th key={i}>
                      <span className="ax-map-head">{h || `Colonne ${i + 1}`}</span>
                      <select
                        aria-label={`Colonne ${h}`}
                        onChange={(e) => {
                          const v = e.target.value;
                          setMap((m) => {
                            const next = { ...m };
                            for (const [k, val] of Object.entries(next)) if (v && val === v) next[Number(k)] = "";
                            next[i] = v;
                            return next;
                          });
                        }}
                        value={map[i] ?? ""}
                      >
                        <option value="">Ignorer</option>
                        {def.fields.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label}
                            {f.required ? " *" : ""}
                          </option>
                        ))}
                      </select>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.slice(0, 6).map((r, ri) => (
                  <tr key={ri}>
                    {table.headers.map((_, i) => (
                      <td className={map[i] ? "" : "pro-muted"} key={i}>
                        {r[i] ?? ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {missing.length ? <Notice tone="error">Colonne obligatoire non choisie : {missing.map((f) => f.label).join(", ")}.</Notice> : null}
          {needsOne ? <Notice tone="error">{kind === "stock" ? "Choisissez au moins la référence ou la désignation." : "Choisissez au moins le nom, le prénom ou la société."}</Notice> : null}
        </section>
      ) : null}

      {table ? (
        <section className="pro-panel">
          <h2 className="pro-h2">3. Import</h2>
          {kind === "stock" ? (
            <div className="pro-chips" style={{ marginBottom: "1rem" }}>
              <button aria-pressed={mode === "replace"} onClick={() => setMode("replace")} type="button">
                Les quantités du fichier remplacent le stock (inventaire)
              </button>
              <button aria-pressed={mode === "add"} onClick={() => setMode("add")} type="button">
                Les quantités s'ajoutent au stock (arrivage)
              </button>
            </div>
          ) : null}
          {kind === "ventes" ? (
            <label className="pro-check" style={{ marginBottom: "1rem" }}>
              <input checked={touchStock} onChange={(e) => setTouchStock(e.target.checked)} type="checkbox" />
              <span>Retirer ces ventes du stock. Laissez décoché pour un historique déjà déduit de votre inventaire actuel.</span>
            </label>
          ) : null}
          <button className="pro-btn" disabled={busy || !allowed || missing.length > 0 || needsOne} onClick={run} type="button">
            {busy ? `Import en cours… ${progress}` : `Importer ${table.rows.length} ligne(s)`}
          </button>
          {result ? (
            <div style={{ marginTop: "1rem" }}>
              <Notice tone={result.errors.length ? "info" : "ok"}>
                {result.created} créé(s), {result.updated} mis à jour{result.errors.length ? `, ${result.errors.length} ligne(s) ignorée(s)` : ""}.
              </Notice>
              {result.errors.length ? (
                <ul className="pro-list">
                  {result.errors.slice(0, 30).map((e, i) => (
                    <li key={i}>
                      <span className="pro-list-meta">
                        Ligne {e.row} : {e.message}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Link className="pro-btn-line" to={def.back}>
                Voir le résultat
              </Link>
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
