import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, checkPasswordStrength, createSession, hashPassword, requireStaff, sha256 } from "../pro/auth.server";
import { all, first, ProError, run } from "../pro/db.server";
import { STAFF_ROLES } from "../pro/perms";

const id = z.number().int().positive();
const INVITE_DAYS = 7;

function token() {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const staffListFn = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireStaff("users");
  const [members, invites] = await Promise.all([
    all<{ id: number; email: string; first_name: string; last_name: string; role: string; status: string; last_login_at: string | null; created_at: string }>(
      "SELECT id, email, first_name, last_name, role, status, last_login_at, created_at FROM users WHERE role IN ('admin','direction','vendeur') ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'direction' THEN 1 ELSE 2 END, first_name",
    ),
    all<{ token_hash: string; email: string; first_name: string; last_name: string; role: string; expires_at: string; created_at: string }>(
      "SELECT token_hash, email, first_name, last_name, role, expires_at, created_at FROM staff_invites WHERE used_at IS NULL AND expires_at > ? ORDER BY created_at DESC",
      new Date().toISOString(),
    ),
  ]);
  return { invites: invites.map(({ token_hash, ...i }) => ({ ...i, key: token_hash.slice(0, 16) })), me: me.id, members };
});

export const inviteStaffFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      email: z.string().trim().toLowerCase().email("Adresse e-mail invalide.").max(160),
      first_name: z.string().trim().min(1, "Indiquez le prénom.").max(60),
      last_name: z.string().trim().min(1, "Indiquez le nom.").max(60),
      role: z.enum(STAFF_ROLES),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("users", "edit");
    if (await first("SELECT id FROM users WHERE email = ?", data.email)) throw new ProError("Un compte existe déjà avec cette adresse.");
    const t = token();
    await run("DELETE FROM staff_invites WHERE email = ? AND used_at IS NULL", data.email);
    await run(
      "INSERT INTO staff_invites (token_hash, email, first_name, last_name, role, created_by, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      await sha256(t),
      data.email,
      data.first_name,
      data.last_name,
      data.role,
      me.id,
      new Date(Date.now() + INVITE_DAYS * 864e5).toISOString(),
    );
    await audit(me, "users", "Invitation créée", `${data.first_name} ${data.last_name} (${data.role})`);
    return { path: `/pro/invitation?t=${t}` };
  });

export const cancelInviteFn = createServerFn({ method: "POST" })
  .validator(z.object({ key: z.string().regex(/^[0-9a-f]{16}$/) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("users", "edit");
    await run("DELETE FROM staff_invites WHERE substr(token_hash, 1, 16) = ? AND used_at IS NULL", data.key);
    await audit(me, "users", "Invitation annulée");
    return { ok: true };
  });

export const updateStaffFn = createServerFn({ method: "POST" })
  .validator(z.object({ role: z.enum(STAFF_ROLES).optional(), status: z.enum(["active", "suspended"]).optional(), userId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("users", "edit");
    if (data.userId === me.id) throw new ProError("Vous ne pouvez pas modifier votre propre accès.");
    const u = await first<{ id: number; role: string; first_name: string; last_name: string }>(
      "SELECT id, role, first_name, last_name FROM users WHERE id = ? AND role IN ('admin','direction','vendeur')",
      data.userId,
    );
    if (!u) throw new ProError("Membre introuvable.", "notfound");
    const losesAdmin = u.role === "admin" && ((data.role && data.role !== "admin") || data.status === "suspended");
    if (losesAdmin) {
      const others = await first<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active' AND id != ?", u.id);
      if (!others?.n) throw new ProError("Il doit rester au moins un gérant actif.");
    }
    if (data.role) await run("UPDATE users SET role = ? WHERE id = ?", data.role, u.id);
    if (data.status) {
      await run("UPDATE users SET status = ? WHERE id = ?", data.status, u.id);
      if (data.status !== "active") await run("DELETE FROM sessions WHERE user_id = ?", u.id);
    }
    await audit(me, "users", "Accès modifié", `${u.first_name} ${u.last_name}${data.role ? ` → ${data.role}` : ""}${data.status ? ` → ${data.status}` : ""}`);
    return { ok: true };
  });

/* ---------- public: accept an invitation ---------- */

export const inviteInfoFn = createServerFn({ method: "GET" })
  .validator(z.object({ t: z.string().regex(/^[0-9a-f]{64}$/) }))
  .handler(async ({ data }) => {
    const i = await first<{ email: string; first_name: string; last_name: string; role: string; expires_at: string; used_at: string | null }>(
      "SELECT email, first_name, last_name, role, expires_at, used_at FROM staff_invites WHERE token_hash = ?",
      await sha256(data.t),
    );
    if (!i || i.used_at || i.expires_at < new Date().toISOString()) return null;
    return { email: i.email, first_name: i.first_name, last_name: i.last_name, role: i.role };
  });

export const acceptInviteFn = createServerFn({ method: "POST" })
  .validator(z.object({ password: z.string().max(200), t: z.string().regex(/^[0-9a-f]{64}$/) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const h = await sha256(data.t);
    const i = await first<{ email: string; first_name: string; last_name: string; role: string; expires_at: string; used_at: string | null; created_by: number | null }>(
      "SELECT email, first_name, last_name, role, expires_at, used_at, created_by FROM staff_invites WHERE token_hash = ?",
      h,
    );
    if (!i || i.used_at || i.expires_at < new Date().toISOString()) throw new ProError("Cette invitation n'est plus valable. Demandez-en une nouvelle au gérant.", "forbidden");
    checkPasswordStrength(data.password);
    if (await first("SELECT id FROM users WHERE email = ?", i.email)) throw new ProError("Un compte existe déjà avec cette adresse.");
    const company = i.created_by ? await first<{ company_id: number | null }>("SELECT company_id FROM users WHERE id = ?", i.created_by) : null;
    const { hash, salt } = await hashPassword(data.password);
    const u = await run(
      `INSERT INTO users (email, password_hash, password_salt, first_name, last_name, job_title, company_id, role, status, validated_at)
       VALUES (?, ?, ?, ?, ?, 'Équipe GLAM', ?, ?, 'active', datetime('now'))`,
      i.email,
      hash,
      salt,
      i.first_name,
      i.last_name,
      company?.company_id ?? null,
      i.role,
    );
    await run("UPDATE staff_invites SET used_at = datetime('now') WHERE token_hash = ?", h);
    await audit({ id: u.id }, "users", "Invitation acceptée", i.email);
    await createSession(u.id);
    return { ok: true };
  });

/* ---------- password reset by the manager ---------- */

const RESET_HOURS = 48;

/** The manager creates a one-time link (48 h) for a team member who forgot the password. */
export const resetStaffPasswordFn = createServerFn({ method: "POST" })
  .validator(z.object({ userId: id }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("users", "edit");
    if (data.userId === me.id) throw new ProError("Pour votre propre compte, utilisez le lien d'un autre gérant.");
    const u = await first<{ id: number; first_name: string; last_name: string; status: string }>(
      "SELECT id, first_name, last_name, status FROM users WHERE id = ? AND role IN ('admin','direction','vendeur')",
      data.userId,
    );
    if (!u) throw new ProError("Membre introuvable.", "notfound");
    if (u.status !== "active") throw new ProError("Réactivez d'abord l'accès de ce membre.");
    const t = token();
    await run("DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL", u.id);
    await run(
      "INSERT INTO password_resets (token_hash, user_id, created_by, expires_at) VALUES (?, ?, ?, ?)",
      await sha256(t),
      u.id,
      me.id,
      new Date(Date.now() + RESET_HOURS * 36e5).toISOString(),
    );
    await audit(me, "users", "Lien de nouveau mot de passe créé", `${u.first_name} ${u.last_name}`);
    return { name: u.first_name, path: `/pro/mot-de-passe?t=${t}` };
  });

async function validReset(t: string) {
  const h = await sha256(t);
  const r = await first<{ user_id: number; expires_at: string; used_at: string | null; email: string; first_name: string; status: string }>(
    `SELECT r.user_id, r.expires_at, r.used_at, u.email, u.first_name, u.status
       FROM password_resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ?`,
    h,
  );
  if (!r || r.used_at || r.expires_at < new Date().toISOString() || r.status !== "active") return null;
  return { ...r, hash: h };
}

export const resetInfoFn = createServerFn({ method: "GET" })
  .validator(z.object({ t: z.string().regex(/^[0-9a-f]{64}$/) }))
  .handler(async ({ data }) => {
    const r = await validReset(data.t);
    return r ? { email: r.email, first_name: r.first_name } : null;
  });

export const resetPasswordFn = createServerFn({ method: "POST" })
  .validator(z.object({ password: z.string().max(200), t: z.string().regex(/^[0-9a-f]{64}$/) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const r = await validReset(data.t);
    if (!r) throw new ProError("Ce lien n'est plus valable. Demandez-en un nouveau au gérant.", "forbidden");
    checkPasswordStrength(data.password);
    const { hash, salt } = await hashPassword(data.password);
    await run("UPDATE users SET password_hash = ?, password_salt = ?, failed_logins = 0, locked_until = NULL WHERE id = ?", hash, salt, r.user_id);
    await run("UPDATE password_resets SET used_at = datetime('now') WHERE token_hash = ?", r.hash);
    // Every other open session of this person is closed.
    await run("DELETE FROM sessions WHERE user_id = ?", r.user_id);
    await audit({ id: r.user_id }, "users", "Nouveau mot de passe choisi", r.email);
    await createSession(r.user_id);
    return { ok: true };
  });

/* ---------- activity log ---------- */

export const auditLogFn = createServerFn({ method: "GET" })
  .validator(z.object({ page: z.number().int().min(1).optional() }))
  .handler(async ({ data }) => {
    await requireStaff("users");
    const page = data.page ?? 1;
    const rows = await all<{ id: number; area: string; action: string; detail: string | null; created_at: string; name: string | null }>(
      `SELECT a.id, a.area, a.action, a.detail, a.created_at, u.first_name || ' ' || u.last_name AS name
       FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 101 OFFSET ?`,
      (page - 1) * 100,
    );
    return { more: rows.length > 100, page, rows: rows.slice(0, 100) };
  });
