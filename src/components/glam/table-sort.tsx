import { useEffect } from "react";

/*
 * Click any column title of a back-office table to sort its rows; click again to reverse.
 * Dates ("16 déc. 2026"), amounts ("12 345 MAD") and numbers sort by value, text alphabetically.
 * Tables sorted by the server (paginated lists) carry data-nosort and keep their own "Trier" menu.
 */
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const coll = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

function cellValue(td: Element | undefined): number | string | null {
  if (!td) return null;
  const raw = (td.getAttribute("data-sort") ?? td.textContent ?? "").replace(/\s+/g, " ").trim();
  if (!raw || raw === "—" || raw === "-") return null;
  let m = raw.match(/^(\d{1,2}) (janv\.|févr\.|mars|avr\.|mai|juin|juil\.|août|sept\.|oct\.|nov\.|déc\.) (\d{4})(?:, (\d{1,2}) h (\d{2}))?/);
  if (m) return Date.UTC(Number(m[3]), MONTHS.indexOf(m[2]), Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0));
  m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const n = raw.replace(/[\s  ]/g, "").replace(/(MAD|DH|DHS|€|%|HT|TTC)+$/i, "").replace(",", ".");
  if (/^[-+]?\d+(\.\d+)?$/.test(n)) return Number(n);
  return raw;
}

function bodyRows(table: HTMLTableElement) {
  const body = table.tBodies[0];
  return body ? Array.from(body.rows) : [];
}

/** A table can be sorted when every body row is a plain row with one cell per column. */
function prepare(table: HTMLTableElement) {
  if (table.hasAttribute("data-nosort")) return;
  const head = table.tHead?.rows[0];
  if (!head || table.tBodies.length !== 1) return;
  const cols = head.cells.length;
  const rows = bodyRows(table);
  const plain = rows.length > 1 && rows.every((r) => r.cells.length === cols && Array.from(r.cells).every((c) => c.colSpan === 1));
  if (!plain) {
    table.removeAttribute("data-sortable");
    return;
  }
  table.setAttribute("data-sortable", "");
  Array.from(head.cells).forEach((th, i) => {
    if (!th.textContent?.trim() || th.querySelector("input,button,select")) return;
    if (th.getAttribute("data-col") === String(i)) return;
    th.setAttribute("data-col", String(i));
    th.setAttribute("tabindex", "0");
    th.setAttribute("title", "Trier sur cette colonne");
  });
}

function order(table: HTMLTableElement, col: number, dir: 1 | -1) {
  const body = table.tBodies[0];
  const rows = bodyRows(table);
  const vals = new Map(rows.map((r) => [r, cellValue(r.cells[col])]));
  const sorted = [...rows].sort((a, b) => {
    const x = vals.get(a) ?? null;
    const y = vals.get(b) ?? null;
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
    return coll.compare(String(x), String(y)) * dir;
  });
  if (sorted.every((r, i) => r === rows[i])) return;
  for (const r of sorted) body.appendChild(r);
}

function toggle(th: HTMLTableCellElement) {
  const table = th.closest("table");
  if (!table || !table.hasAttribute("data-sortable")) return;
  const col = Number(th.getAttribute("data-col"));
  const was = th.getAttribute("aria-sort");
  let dir: 1 | -1;
  if (was === "ascending") dir = -1;
  else if (was === "descending") dir = 1;
  else {
    const first = bodyRows(table).map((r) => cellValue(r.cells[col])).find((v) => v != null);
    dir = typeof first === "number" ? -1 : 1; // dates and amounts: newest / highest first
  }
  table.querySelectorAll("thead th[aria-sort]").forEach((h) => h.removeAttribute("aria-sort"));
  th.setAttribute("aria-sort", dir === 1 ? "ascending" : "descending");
  table.setAttribute("data-sort-col", String(col));
  table.setAttribute("data-sort-dir", String(dir));
  order(table, col, dir);
}

export function TableSort() {
  useEffect(() => {
    let frame = 0;
    const scan = () => {
      frame = 0;
      document.querySelectorAll<HTMLTableElement>("table.pro-table").forEach((t) => {
        prepare(t);
        const col = t.getAttribute("data-sort-col");
        if (col != null && t.hasAttribute("data-sortable")) order(t, Number(col), Number(t.getAttribute("data-sort-dir")) === -1 ? -1 : 1);
      });
    };
    const later = () => {
      if (!frame) frame = requestAnimationFrame(scan);
    };
    const pick = (e: Event) => {
      const target = e.target as Element | null;
      if (!target || target.closest("a,button,input,select,label")) return;
      const th = target.closest<HTMLTableCellElement>("table.pro-table[data-sortable] thead th[data-col]");
      if (!th) return;
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
      }
      toggle(th);
    };
    scan();
    const watch = new MutationObserver(later);
    watch.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("click", pick);
    document.addEventListener("keydown", pick);
    return () => {
      watch.disconnect();
      document.removeEventListener("click", pick);
      document.removeEventListener("keydown", pick);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
