import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  adminIds,
  assertSameOrigin,
  checkPasswordStrength,
  currentUser,
  destroySession,
  hashPassword,
  login,
  notify,
  sha256,
  createSession,
  requireUser,
} from "./auth.server";
import { first, ProError, run } from "./db.server";
import { isStaff } from "@/lib/pro/perms";

const email = z.string().trim().toLowerCase().email("Adresse e-mail invalide.").max(160);
const text = (max: number) => z.string().trim().max(max);

export const ACTIVITIES = [
  "Architecte",
  "Architecte d'intérieur",
  "Décorateur",
  "Promoteur immobilier",
  "Hôtellerie et restauration",
  "Bureau d'études",
  "Entreprise d'aménagement",
  "Autre",
] as const;

export const getMe = createServerFn({ method: "GET" }).handler(async () => {
  const user = await currentUser();
  if (!user) return null;
  const company = user.company_id
    ? await first<{
        id: number;
        name: string;
        activity: string;
        tier: string;
        tier_name: string | null;
        advisor_id: number | null;
      }>(
        `SELECT c.id, c.name, c.activity, c.tier, t.name AS tier_name, c.advisor_id
         FROM companies c LEFT JOIN tiers t ON t.slug = c.tier WHERE c.id = ?`,
        user.company_id,
      )
    : null;
  const advisor = company?.advisor_id
    ? await first<{ id: number; name: string; title: string | null; email: string | null; phone: string | null; whatsapp: string | null }>(
        "SELECT id, name, title, email, phone, whatsapp FROM advisors WHERE id = ? AND active = 1",
        company.advisor_id,
      )
    : null;
  const unread = await first<{ n: number }>(
    isStaff(user.role)
      ? "SELECT COUNT(*) AS n FROM notifications WHERE read_at IS NULL AND (for_admin = 1 OR user_id = ?)"
      : "SELECT COUNT(*) AS n FROM notifications WHERE read_at IS NULL AND for_admin = 0 AND (user_id = ? OR company_id = ?)",
    user.id,
    ...(isStaff(user.role) ? [] : [user.company_id ?? -1]),
  );
  return { advisor, company, unread: unread?.n ?? 0, user };
});

export const registerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      activity: z.enum(ACTIVITIES),
      address: text(200).optional(),
      city: text(80).min(1, "Indiquez la ville."),
      company: text(120).min(2, "Indiquez le nom de l'entreprise."),
      consent: z.literal(true, { message: "Merci d'accepter le traitement de vos données." }),
      country: text(60).optional(),
      description: text(600).optional(),
      email,
      first_name: text(60).min(1, "Indiquez votre prénom."),
      ice: text(30).optional(),
      job_title: text(80).min(1, "Indiquez votre fonction."),
      last_name: text(60).min(1, "Indiquez votre nom."),
      password: z.string().max(200),
      phone: text(30).min(6, "Indiquez un numéro de téléphone."),
      website: text(160).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    checkPasswordStrength(data.password);
    const exists = await first("SELECT id FROM users WHERE email = ?", data.email);
    if (exists) throw new ProError("Un compte existe déjà avec cette adresse. Connectez-vous.");
    const c = await run(
      `INSERT INTO companies (name, activity, ice, address, city, country, website, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      data.company,
      data.activity,
      data.ice || null,
      data.address || null,
      data.city,
      data.country || "Maroc",
      data.website || null,
      data.description || null,
    );
    const { hash, salt } = await hashPassword(data.password);
    const u = await run(
      `INSERT INTO users (email, password_hash, password_salt, first_name, last_name, job_title, phone, company_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      data.email,
      hash,
      salt,
      data.first_name,
      data.last_name,
      data.job_title,
      data.phone,
      c.id,
    );
    await createSession(u.id);
    if ((await adminIds()).length)
      await notify(
        { admin: true },
        "Nouvelle demande de compte",
        `${data.first_name} ${data.last_name}, ${data.job_title} chez ${data.company} (${data.activity}, ${data.city})`,
        `/pro/admin/comptes/${c.id}`,
      );
    return { ok: true };
  });

export const loginFn = createServerFn({ method: "POST" })
  .validator(z.object({ email, password: z.string().min(1, "Indiquez votre mot de passe.").max(200) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const status = await login(data.email, data.password);
    return { status };
  });

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  await destroySession();
  return { ok: true };
});

export const setupStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const a = await first("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  return { needed: !a };
});

export const setupAdminFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      code: z.string().trim().max(60),
      email,
      first_name: text(60).min(1),
      last_name: text(60).min(1),
      password: z.string().max(200),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    if (await first("SELECT id FROM users WHERE role = 'admin' LIMIT 1"))
      throw new ProError("Un administrateur existe déjà.", "forbidden");
    const row = await first<{ value: string }>("SELECT value FROM settings WHERE key = 'setup_code_sha256'");
    if (!row || (await sha256(data.code.toUpperCase())) !== row.value)
      throw new ProError("Code d'installation incorrect.", "forbidden");
    checkPasswordStrength(data.password);
    if (await first("SELECT id FROM users WHERE email = ?", data.email))
      throw new ProError("Cette adresse est déjà utilisée.");
    const c = await run(
      "INSERT INTO companies (name, activity, city, tier) VALUES ('GLAM lighting', 'Autre', 'Rabat', 'signature')",
    );
    const { hash, salt } = await hashPassword(data.password);
    const u = await run(
      `INSERT INTO users (email, password_hash, password_salt, first_name, last_name, job_title, company_id, role, status, validated_at)
       VALUES (?, ?, ?, ?, ?, 'Équipe GLAM', ?, 'admin', 'active', datetime('now'))`,
      data.email,
      hash,
      salt,
      data.first_name,
      data.last_name,
      c.id,
    );
    await run("DELETE FROM settings WHERE key = 'setup_code_sha256'");
    await createSession(u.id);
    return { ok: true };
  });

export const updateProfileFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      address: text(200).optional(),
      city: text(80).optional(),
      company: text(120).min(2).optional(),
      description: text(600).optional(),
      first_name: text(60).min(1),
      ice: text(30).optional(),
      job_title: text(80).optional(),
      last_name: text(60).min(1),
      phone: text(30).optional(),
      website: text(160).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireUser();
    await run(
      "UPDATE users SET first_name = ?, last_name = ?, job_title = ?, phone = ? WHERE id = ?",
      data.first_name,
      data.last_name,
      data.job_title || null,
      data.phone || null,
      u.id,
    );
    if (u.company_id && data.company)
      await run(
        "UPDATE companies SET name = ?, ice = ?, address = ?, city = ?, website = ?, description = ? WHERE id = ?",
        data.company,
        data.ice || null,
        data.address || null,
        data.city || null,
        data.website || null,
        data.description || null,
        u.company_id,
      );
    return { ok: true };
  });

export const changePasswordFn = createServerFn({ method: "POST" })
  .validator(z.object({ current: z.string().max(200), next: z.string().max(200) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const u = await requireUser();
    const row = await first<{ password_hash: string; password_salt: string }>(
      "SELECT password_hash, password_salt FROM users WHERE id = ?",
      u.id,
    );
    if (!row || (await hashPassword(data.current, row.password_salt)).hash !== row.password_hash)
      throw new ProError("Mot de passe actuel incorrect.");
    checkPasswordStrength(data.next);
    const { hash, salt } = await hashPassword(data.next);
    await run("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?", hash, salt, u.id);
    await run("DELETE FROM sessions WHERE user_id = ?", u.id);
    await createSession(u.id);
    return { ok: true };
  });

export const companyProfileFn = createServerFn({ method: "GET" }).handler(async () => {
  const u = await requireUser();
  const company = u.company_id
    ? await first<Record<string, string | number | null>>(
        "SELECT name, activity, ice, address, city, country, website, description, tier, created_at FROM companies WHERE id = ?",
        u.company_id,
      )
    : null;
  return { company, user: u };
});
