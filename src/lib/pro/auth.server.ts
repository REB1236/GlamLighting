import { deleteCookie, getCookie, getRequest, getRequestHeader, setCookie } from "@tanstack/react-start/server";

import { all, first, ProError, run } from "./db.server";
import { can, isStaff, type Area, type Role } from "./perms";

const COOKIE = "glam_pro";
const SESSION_DAYS = 14;
const ITERATIONS = 100_000;

export interface SessionUser {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  job_title: string | null;
  phone: string | null;
  role: Role;
  status: "pending" | "active" | "rejected" | "suspended";
  company_id: number | null;
}

function hex(buf: ArrayBuffer | Uint8Array) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(bytes: number) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return hex(a);
}

export async function sha256(text: string) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

export async function hashPassword(password: string, salt = randomHex(16)) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { hash: "SHA-256", iterations: ITERATIONS, name: "PBKDF2", salt: new TextEncoder().encode(salt) },
    key,
    256,
  );
  return { hash: hex(bits), salt };
}

function sameString(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function checkPasswordStrength(p: string) {
  if (p.length < 10) throw new ProError("Le mot de passe doit contenir au moins 10 caractères.");
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p))
    throw new ProError("Le mot de passe doit contenir des lettres et des chiffres.");
}

/** Mutating calls must come from this site. */
function hostOf(url: string | undefined) {
  try {
    return url ? new URL(url).host : null;
  } catch {
    return null;
  }
}

/**
 * Refuses a change requested from another site (CSRF). Browsers send Origin with every POST; when it is missing,
 * the browser's Sec-Fetch-Site or Referer decides, and a request with none of them is refused.
 * Page loads (GET) are not concerned.
 */
export function assertSameOrigin() {
  const host = getRequestHeader("host");
  const origin = getRequestHeader("origin");
  if (origin) {
    if (host && hostOf(origin) !== host) throw new ProError("Requête refusée.", "forbidden");
    return;
  }
  const method = (getRequest()?.method ?? "GET").toUpperCase();
  if (method === "GET" || method === "HEAD") return;
  const site = getRequestHeader("sec-fetch-site");
  if (site) {
    if (site === "same-origin") return;
    throw new ProError("Requête refusée.", "forbidden");
  }
  if (host && hostOf(getRequestHeader("referer")) === host) return;
  throw new ProError("Requête refusée.", "forbidden");
}

export async function createSession(userId: number) {
  // Every way in counts as a login (form, invitation, new password), so "last login" is never left empty.
  await run("UPDATE users SET last_login_at = datetime('now') WHERE id = ?", userId);
  const token = randomHex(32);
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await run(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    await sha256(token),
    userId,
    expires.toISOString(),
  );
  setCookie(COOKIE, token, {
    expires,
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: true,
  });
}

export async function destroySession() {
  const token = getCookie(COOKIE);
  if (token) await run("DELETE FROM sessions WHERE token_hash = ?", await sha256(token));
  deleteCookie(COOKIE, { path: "/" });
}

export async function currentUser(): Promise<SessionUser | null> {
  return userFromToken(getCookie(COOKIE));
}

export function tokenFromRequest(request: Request) {
  const raw = request.headers.get("cookie") ?? "";
  const m = raw.match(/(?:^|;\s*)glam_pro=([0-9a-f]{64})/);
  return m?.[1];
}

export async function userFromToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token || token.length !== 64) return null;
  const row = await first<SessionUser & { expires_at: string }>(
    `SELECT u.id, u.email, u.first_name, u.last_name, u.job_title, u.phone, u.role, u.status, u.company_id, s.expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
    await sha256(token),
  );
  if (!row) return null;
  if (row.expires_at < new Date().toISOString()) {
    await run("DELETE FROM sessions WHERE token_hash = ?", await sha256(token));
    return null;
  }
  const { expires_at: _e, ...user } = row;
  return user;
}

/** An active professional (or an admin acting as one). */
export async function requireUser(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) throw new ProError("Veuillez vous connecter.", "auth");
  if (u.status !== "active") throw new ProError("Votre compte n'est pas encore validé.", "forbidden");
  return u;
}

export async function requireCompanyUser(): Promise<SessionUser & { company_id: number }> {
  const u = await requireUser();
  if (!u.company_id) throw new ProError("Aucune entreprise liée à ce compte.", "forbidden");
  return u as SessionUser & { company_id: number };
}

export async function requireAdmin(): Promise<SessionUser> {
  const u = await requireUser();
  if (u.role !== "admin") throw new ProError("Accès réservé à l'équipe GLAM.", "forbidden");
  return u;
}

/** A member of the GLAM team allowed to see (or change) one area of the back-office. */
export async function requireStaff(area: Area, mode: "view" | "edit" = "view"): Promise<SessionUser> {
  const u = await requireUser();
  if (!isStaff(u.role)) throw new ProError("Accès réservé à l'équipe GLAM.", "forbidden");
  if (!can(u.role, area, mode))
    throw new ProError(mode === "edit" ? "Votre accès ne permet pas de modifier cette rubrique." : "Votre accès ne permet pas d'ouvrir cette rubrique.", "forbidden");
  return u;
}

/** Keeps a trace of who changed what, shown in Utilisateurs › Journal d'activité. */
export async function audit(user: { id: number }, area: Area | "auth", action: string, detail?: string | null) {
  try {
    await run("INSERT INTO audit_log (user_id, area, action, detail) VALUES (?, ?, ?, ?)", user.id, area, action.slice(0, 120), detail ? detail.slice(0, 500) : null);
  } catch {
    /* the trace never blocks the work */
  }
}

export async function login(email: string, password: string) {
  const u = await first<{
    id: number;
    password_hash: string;
    password_salt: string;
    status: string;
    failed_logins: number;
    locked_until: string | null;
  }>("SELECT id, password_hash, password_salt, status, failed_logins, locked_until FROM users WHERE email = ?", email);
  const generic = new ProError("Adresse e-mail ou mot de passe incorrect.", "auth");
  if (!u) {
    await hashPassword(password);
    throw generic;
  }
  if (u.locked_until && u.locked_until > new Date().toISOString())
    throw new ProError("Trop de tentatives. Réessayez dans 15 minutes.", "auth");
  const { hash } = await hashPassword(password, u.password_salt);
  if (!sameString(hash, u.password_hash)) {
    const fails = u.failed_logins + 1;
    await run(
      "UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?",
      fails >= 8 ? 0 : fails,
      fails >= 8 ? new Date(Date.now() + 15 * 6e4).toISOString() : null,
      u.id,
    );
    throw generic;
  }
  await run("UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?", u.id);
  await run("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?", u.id, new Date().toISOString());
  await createSession(u.id);
  return u.status;
}

export async function notify(
  target: { company_id?: number | null; user_id?: number | null; admin?: boolean },
  title: string,
  body?: string | null,
  link?: string | null,
) {
  await run(
    "INSERT INTO notifications (company_id, user_id, for_admin, title, body, link) VALUES (?, ?, ?, ?, ?, ?)",
    target.company_id ?? null,
    target.user_id ?? null,
    target.admin ? 1 : 0,
    title,
    body ?? null,
    link ?? null,
  );
}

export async function adminIds() {
  return (await all<{ id: number }>("SELECT id FROM users WHERE role IN ('admin','direction','vendeur') AND status = 'active'")).map((r) => r.id);
}
