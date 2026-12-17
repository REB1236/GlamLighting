// Copies the site's source code to GitHub (REB1236/GlamLighting, branch "sauvegarde-site") after each production build.
// Runs on Vercel, where GITHUB_BACKUP_TOKEN is set. It never fails the build and never prints the key.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const token = process.env.GITHUB_BACKUP_TOKEN;
const repo = process.env.GITHUB_BACKUP_REPO || "REB1236/GlamLighting";
const branch = process.env.GITHUB_BACKUP_BRANCH || "sauvegarde-site";
const isProd = process.env.VERCEL_ENV === "production" || process.env.BACKUP_FORCE === "1";
const url = process.env.GITHUB_BACKUP_URL || `https://github.com/${repo}.git`;

if (!token && !process.env.GITHUB_BACKUP_URL) {
  console.log("[sauvegarde] GITHUB_BACKUP_TOKEN absent : pas de sauvegarde GitHub.");
  process.exit(0);
}
if (!isProd) {
  console.log("[sauvegarde] Pas une mise en production : pas de sauvegarde.");
  process.exit(0);
}

const gitDir = mkdtempSync(join(tmpdir(), "glam-backup-"));
const auth = token ? ["-c", `http.extraHeader=Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}`] : [];
const hide = (s) => (token ? String(s).split(token).join("***") : String(s));
const git = (args, opts = {}) =>
  execFileSync("git", ["--git-dir", gitDir, "--work-tree", process.cwd(), "-c", "user.name=Sauvegarde GLAM", "-c", "user.email=sauvegarde@glamlighting.ma", ...auth, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 150_000,
    ...opts,
  });

try {
  git(["init", "-q"]);
  // Never copied: installed packages, build output, local data, settings and secrets.
  writeFileSync(join(gitDir, "info", "exclude"), ["node_modules/", ".output/", ".vercel/", ".data/", ".tanstack/", ".nitro/", "dist/", ".env*", "*.log", ""].join("\n"));
  git(["remote", "add", "origin", url]);
  let parent = null;
  try {
    git(["fetch", "-q", "--depth=1", "--filter=blob:none", "origin", branch]);
    parent = git(["rev-parse", "FETCH_HEAD"]).trim();
    git(["reset", "-q", "--soft", parent]);
  } catch {
    console.log("[sauvegarde] Première sauvegarde sur la branche " + branch + ".");
  }
  git(["add", "-A"]);
  const changed = parent ? git(["diff", "--cached", "--name-only", parent]).trim() : "all";
  if (!changed) {
    console.log("[sauvegarde] Code identique à la dernière sauvegarde.");
    process.exit(0);
  }
  const when = new Date().toISOString().slice(0, 16).replace("T", " ");
  const id = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || "local";
  git(["commit", "-q", "-m", `Sauvegarde du site (${when} UTC)`, "-m", `Mise en ligne Vercel : ${id}`]);
  git(["push", "-q", "origin", `HEAD:refs/heads/${branch}`]);
  console.log(`[sauvegarde] Code envoyé sur GitHub (${repo}, branche ${branch}).`);
} catch (e) {
  console.log("[sauvegarde] Échec de la sauvegarde GitHub (la mise en ligne continue) : " + hide(e.stderr || e.message).slice(0, 400));
}
process.exit(0);
