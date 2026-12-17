import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { Kpi } from "@/components/glam/admin-ui";
import { fmtDate, Notice, PageHead } from "@/components/glam/pro-ui";
import { erpFinalizeFn, erpImportFn, erpStateFn } from "@/lib/admin/erp.functions";
import { can } from "@/lib/pro/perms";

export const Route = createFileRoute("/pro/_espace/admin/reprise")({
  loader: async ({ context }) => (can(context.me.user.role, "settings", "edit") ? erpStateFn() : null),
  head: () => ({ meta: [{ title: "Reprise des données · Administration | GLAM lighting" }] }),
  component: Reprise,
});

type Kind = "ventes" | "clients" | "tarifs" | "paiements";
const ORDER: Kind[] = ["clients", "ventes", "paiements", "tarifs"];
const LABEL: Record<Kind, string> = { clients: "Fichier clients", paiements: "Paiements par commande", tarifs: "Liste de prix", ventes: "Détail des ventes" };
const BATCH: Record<Kind, number> = { clients: 1000, paiements: 1000, tarifs: 1000, ventes: 150 };

type Grid = string[][];
interface Loaded {
  kind: Kind;
  name: string;
  rows: Record<string, unknown>[];
  count: number;
  note?: string;
  showrooms?: string[];
  showroom?: string;
  raw?: Record<string, string>[];
}

function parseCsv(text: string): Grid {
  const head = text.slice(0, text.indexOf("\n"));
  const sep = (head.match(/;/g)?.length ?? 0) >= (head.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: Grid = [];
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
  return rows.filter((r) => r.some((c) => c.trim()));
}

function cellText(v: unknown) {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 19).replace("T", " ");
  return String(v);
}

/** Text exported as UTF-8 but read as Latin-1 ("DÃ©corateur") is put back as it was. */
function fix(v: string | undefined): string | null {
  if (v == null) return null;
  let t = v;
  if (/[ÃÂ]/.test(t)) {
    try {
      t = decodeURIComponent(escape(t));
    } catch {
      /* keep as is */
    }
  }
  t = t.replace(/\s+/g, " ").trim();
  return t || null;
}

function num(v: string | undefined) {
  if (v == null || v.trim() === "") return null;
  const n = Number(v.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function phone(v: string | null) {
  if (!v) return null;
  let d = v.replace(/\D/g, "");
  if (d.startsWith("212") && d.length >= 12) d = `0${d.slice(3)}`;
  if (d.length === 9) d = `0${d}`;
  return d || null;
}

function toObjects(grid: Grid) {
  const headers = grid[0].map((h) => h.trim());
  return grid.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])) as Record<string, string>);
}

function detect(headers: string[]): Kind | null {
  const h = new Set(headers.map((x) => x.trim().toLowerCase()));
  if (h.has("id cmd") && h.has("statut cmd")) return "ventes";
  if (h.has("montant_paye_ttc") && h.has("ref commande")) return "paiements";
  if (h.has("id_product") && (h.has("prix vente ttc") || h.has("prix vente ht"))) return "tarifs";
  if (h.has("id client") && (h.has("telephone") || h.has("email"))) return "clients";
  return null;
}

function buildSales(rows: Record<string, string>[]) {
  const orders = new Map<string, Record<string, unknown> & { lines: Record<string, unknown>[] }>();
  for (const r of rows) {
    const id = r["ID CMD"]?.trim();
    if (!id) continue;
    let o = orders.get(id);
    if (!o) {
      o = {
        avoir: num(r["Avoir TTC"]),
        client: fix(r.CLIENT),
        client_id: fix(r["ID CLIENT"]),
        date: r["DATE CMD"] ?? "",
        disc: num(r["MONTANT REMISE CMD"]),
        ext: id,
        inv: fix(r["NUM FACTURE"]),
        lines: [],
        pay: fix(r["MODE PAIEMENT CMD"]),
        seller: fix(r["NOM COMMERCIAL"])?.replace(/\s*\(.*$/, "") ?? null,
        showroom: fix(r.SHOWROOM),
        status: fix(r["STATUT CMD"]),
      };
      orders.set(id, o);
    }
    // Order-level amounts may sit on any line of the order.
    const disc = num(r["MONTANT REMISE CMD"]);
    if (disc != null && disc > ((o.disc as number | null) ?? 0)) o.disc = disc;
    const avoir = num(r["Avoir TTC"]);
    if (avoir != null && avoir > ((o.avoir as number | null) ?? 0)) o.avoir = avoir;
    if (!o.inv) o.inv = fix(r["NUM FACTURE"]);
    o.lines.push({
      brand: fix(r.MARQUE),
      init: num(r["PRIX INITIAL PRODUIT TTC"]),
      label: fix(r["NOM PRODUIT"])?.slice(0, 300) ?? null,
      pa: num(r["PRIX ACHAT TTC"]),
      pv: num(r["Prix VENTE TTC"]),
      qty: num(r["QUANTITE COMMANDEE"]),
      ref: fix(r["REF PRODUIT"])?.slice(0, 80) ?? null,
      tot: num(r["TOTAL PV TTC"]),
    });
  }
  return [...orders.values()];
}

function buildClients(rows: Record<string, string>[], checked: Map<string, string>) {
  return rows
    .filter((r) => r["ID client"]?.trim())
    .map((r) => {
      const raw = fix(r.Telephone);
      return {
        cat: fix(r.category),
        email: fix(r.Email),
        ext: r["ID client"].trim(),
        first: fix(r.Prenom),
        ice: fix(r.ICE),
        last: fix(r.Nom),
        mobile: phone(fix(r.Mobile)),
        phone: (raw && checked.get(raw)) || phone(raw),
        presc: fix(r.typeprescripteur),
        showroom: fix(r.Showroom),
        src: fix(r["source client"]),
        type: fix(r.type),
      };
    });
}

function buildPrices(rows: Record<string, string>[], showroom: string | undefined) {
  return rows
    .filter((r) => r.id_product?.trim() && (!showroom || fix(r.Showroom) === showroom))
    .map((r) => ({
      brand: fix(r.Marque),
      name: fix(r["Nom produit"])?.slice(0, 300) ?? null,
      net: fix(r.RESEAU),
      pa: num(r["Prix Achat TTC"]),
      pa_ht: num(r["prix achat HT"]),
      pid: r.id_product.trim(),
      pv: num(r["Prix vente TTC"]),
      pv_ht: num(r["prix vente HT"]),
      ref: fix(r.reference),
      rem: num(r["Pourcentage de remise"]),
    }));
}

function buildPayments(rows: Record<string, string>[]) {
  return rows
    .filter((r) => r.ID?.trim())
    .map((r) => ({ avoir: Math.max(0, num(r["MONTANT AVOIR TTC"]) ?? 0), ext: r.ID.trim(), paid: Math.max(0, num(r.MONTANT_PAYE_TTC) ?? 0) }));
}

function loadedFrom(kind: Kind, name: string, objs: Record<string, string>[], checked: Map<string, string>): Loaded {
  if (kind === "paiements") return { count: objs.length, kind, name, note: `${objs.length} commandes : montant payé et avoirs`, rows: buildPayments(objs) };
  if (kind === "ventes") {
    const rows = buildSales(objs);
    return { count: objs.length, kind, name, note: `${objs.length} lignes, ${rows.length} commandes`, rows };
  }
  if (kind === "clients") return { count: objs.length, kind, name, note: checked.size ? `${objs.length} fiches · ${checked.size} numéros vérifiés repris de l'onglet de contrôle` : undefined, rows: buildClients(objs, checked) };
  const showrooms = [...new Set(objs.map((r) => fix(r.Showroom)).filter(Boolean) as string[])].sort();
  const showroom = showrooms.includes("Rabat Agdal") ? "Rabat Agdal" : showrooms[0];
  return { count: objs.length, kind, name, raw: objs, rows: buildPrices(objs, showroom), showroom, showrooms };
}

async function readFile(file: File): Promise<Loaded | string> {
  if (/\.csv$/i.test(file.name) || file.type === "text/csv") {
    const grid = parseCsv(await file.text());
    if (grid.length < 2) return `${file.name} : fichier vide.`;
    const kind = detect(grid[0]);
    if (!kind) return `${file.name} : colonnes non reconnues. Utilisez les exports « détail des ventes », « liste de prix » ou « clients » de l'ancien logiciel.`;
    return loadedFrom(kind, file.name, toObjects(grid), new Map());
  }
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    // Never leave the page reading forever: a blocked or stuck reader ends with a message.
    const book = await Promise.race([
      readXlsxFile(file),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("lecture trop longue, enregistrez le fichier en CSV et réessayez")), 120000)),
    ]);
    const sheets = book.map((s) => s.data.map((r) => r.map(cellText)).filter((r) => r.some((c) => c.trim())));
    // Optional sheet of checked phone numbers: original number, normalised number, status.
    const checked = new Map<string, string>();
    for (const g of sheets) {
      if (!g.length) continue;
      const ti = g[0].findIndex((h) => /t[ée]l[ée]phone/i.test(h));
      const ni = g[0].findIndex((h) => /normalis/i.test(h));
      if (ti < 0 || ni < 0) continue;
      const si = g[0].findIndex((h) => /statut/i.test(h));
      for (const r of g.slice(1)) if (r[ti] && r[ni] && (si < 0 || /conserv/i.test(r[si] ?? ""))) checked.set(r[ti].trim(), r[ni].trim());
    }
    for (const g of sheets) {
      if (g.length < 2) continue;
      const kind = detect(g[0]);
      if (kind) return loadedFrom(kind, file.name, toObjects(g), checked);
    }
    return `${file.name} : aucun onglet reconnu.`;
  }
  return `${file.name} : format non pris en charge (CSV ou .xlsx).`;
}

function Reprise() {
  const state = Route.useLoaderData();
  const router = useRouter();
  const [files, setFiles] = useState<Loaded[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!state) return <Notice tone="error">Seul le gérant peut importer les données de l'ancien logiciel.</Notice>;

  async function onFiles(list: FileList) {
    setReading(true);
    setError(null);
    setDone([]);
    const loaded: Loaded[] = [];
    const warn: string[] = [];
    for (const f of Array.from(list)) {
      try {
        const r = await readFile(f);
        if (typeof r === "string") warn.push(r);
        else loaded.push(r);
      } catch (e) {
        warn.push(`${f.name} : lecture impossible (${e instanceof Error ? e.message : "erreur"}).`);
      }
    }
    loaded.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    setFiles(loaded);
    setWarnings(warn);
    setReading(false);
  }

  function pickShowroom(i: number, showroom: string) {
    setFiles((fs) => fs.map((f, j) => (j === i && f.raw ? { ...f, rows: buildPrices(f.raw, showroom || undefined), showroom } : f)));
  }

  async function run() {
    setBusy(true);
    setError(null);
    const report: string[] = [];
    try {
      for (const f of files) {
        const t = { created: 0, skipped: 0, updated: 0 };
        const errors: string[] = [];
        for (let i = 0; i < f.rows.length; i += BATCH[f.kind]) {
          setProgress(`${LABEL[f.kind]} : ${Math.min(i + BATCH[f.kind], f.rows.length)} / ${f.rows.length}`);
          const r = await erpImportFn({ data: { kind: f.kind, rows: f.rows.slice(i, i + BATCH[f.kind]) } as Parameters<typeof erpImportFn>[0]["data"] });
          t.created += r.created;
          t.updated += r.updated;
          t.skipped += r.skipped;
          errors.push(...r.errors.map((e) => e.message));
        }
        await erpFinalizeFn({ data: { ...t, file: f.name.slice(0, 200), kind: f.kind, rows: f.rows.length } });
        report.push(
          `${LABEL[f.kind]} : ${t.created} ajouté(s), ${t.updated} mis à jour${t.skipped ? (f.kind === "paiements" ? `, ${t.skipped} commande(s) absente(s) du site (devis)` : `, ${t.skipped} devis non repris`) : ""}${errors.length ? `, ${errors.length} ignoré(s) (${errors.slice(0, 3).join(" ; ")})` : ""}.`,
        );
      }
      setDone(report);
      setFiles([]);
      await router.invalidate();
    } catch (e) {
      setDone(report);
      setError(`Import interrompu : ${e instanceof Error ? e.message : "erreur"}. Relancez : ce qui est déjà importé sera mis à jour, pas dupliqué.`);
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  return (
    <>
      <PageHead
        kicker="Administration"
        lead="Reprenez l'historique de l'ancien logiciel : ventes, clients et prix. Vous pouvez réimporter un export plus récent à tout moment : les commandes, clients et produits déjà présents sont mis à jour, jamais dupliqués."
        title="Reprise des données"
      >
        <Link className="pro-btn-line" to="/pro/admin/pilotage">
          Voir le pilotage
        </Link>
      </PageHead>

      <div className="ax-kpis">
        <Kpi label="Ventes reprises" note={state.sales.first ? `du ${fmtDate(state.sales.first)} au ${fmtDate(state.sales.last)}` : "aucune pour l'instant"} value={String(state.sales.n)} />
        <Kpi label="Contacts repris" note={`dont ${state.contacts.clients ?? 0} clients acheteurs`} value={String(state.contacts.n)} />
        <Kpi label="Prix produits" note="prix d'achat et de vente" value={String(state.prices)} />
      </div>

      <section className="pro-panel">
        <h2 className="pro-h2">1. Les fichiers</h2>
        <p className="pro-muted">
          Déposez un ou plusieurs exports en même temps (CSV ou Excel) : le détail des ventes, les paiements par commande, le fichier clients, la liste de prix. Le type de chaque fichier est reconnu tout seul. Les fichiers sont lus sur
          votre appareil et seules les colonnes utiles sont envoyées.
        </p>
        <input accept=".csv,.xlsx" aria-label="Exports de l'ancien logiciel" disabled={busy || reading} multiple onChange={(e) => e.target.files?.length && onFiles(e.target.files)} type="file" />
        {reading ? <p className="pro-muted">Lecture des fichiers…</p> : null}
        {warnings.map((w) => (
          <Notice key={w} tone="error">
            {w}
          </Notice>
        ))}
      </section>

      {files.length ? (
        <section className="pro-panel">
          <h2 className="pro-h2">2. Vérification</h2>
          <ul className="pro-list">
            {files.map((f, i) => (
              <li key={f.name}>
                <strong>{LABEL[f.kind]}</strong> · {f.name}
                <span className="pro-list-meta">
                  {f.note ?? `${f.count} ligne(s)`}
                  {f.kind === "tarifs" ? ` · ${f.rows.length} prix retenus` : ""}
                </span>
                {f.showrooms && f.showrooms.length > 1 ? (
                  <label className="ax-inline" style={{ marginTop: "0.5rem" }}>
                    Prix du showroom{" "}
                    <select onChange={(e) => pickShowroom(i, e.target.value)} value={f.showroom ?? ""}>
                      {f.showrooms.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="pro-small pro-muted">
            Les devis ne sont pas repris comme ventes. Le statut d'origine de chaque commande est conservé et visible dans le pilotage. Les ventes reprises ne modifient pas le stock.
          </p>
          <button className="pro-btn" disabled={busy} onClick={run} type="button">
            {busy ? `Import en cours… ${progress}` : "Importer"}
          </button>
        </section>
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}
      {done.length ? (
        <Notice tone="ok">
          {done.map((d) => (
            <span key={d} style={{ display: "block" }}>
              {d}
            </span>
          ))}
        </Notice>
      ) : null}

      {state.history.length ? (
        <section className="pro-panel">
          <h2 className="pro-h2">Derniers imports</h2>
          <div className="pro-table-wrap" style={{ border: 0 }}>
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Fichier</th>
                  <th className="num">Ajoutés</th>
                  <th className="num">Mis à jour</th>
                  <th>Par</th>
                </tr>
              </thead>
              <tbody>
                {state.history.map((h) => (
                  <tr key={h.id}>
                    <td>{fmtDate(h.created_at, true)}</td>
                    <td>{LABEL[h.kind as Kind] ?? h.kind}</td>
                    <td className="pro-small">{h.file}</td>
                    <td className="num">{h.created}</td>
                    <td className="num">{h.updated}</td>
                    <td>{h.who ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}
