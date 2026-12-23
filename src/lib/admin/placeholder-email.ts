/** Edit distance between two short words. */
function distance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/**
 * Addresses made up at the till when the client gives none: name@monluminaire.ma, its many misspellings,
 * and name.monluminaire@gmail.com. They reach nobody.
 */
export function isPlaceholderEmail(email: string | null | undefined) {
  const e = (email ?? "").trim().toLowerCase();
  if (!e) return false;
  if (e.includes("monlum")) return true;
  const label = (e.split("@").pop() ?? "").split(".")[0].replace(/^xn--/, "").replace(/-[a-z0-9]+$/, "");
  return /^([mo]|lonl)/.test(label) && distance(label, "monluminaire") <= 5;
}
