import { getRequestHeader } from "@tanstack/react-start/server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { productById } from "../catalog.server";
import { assertSameOrigin, audit, notify, requireStaff, sha256 } from "../pro/auth.server";
import { all, first, nextNumber, ProError, run } from "../pro/db.server";
import { INQUIRY_KINDS, INQUIRY_STATUS, PROFILES, SLOTS } from "./inquiry-options";
import { homeContent } from "./live.server";
import { mailReady, sendMail } from "./mail.server";

type Keys<T> = [keyof T & string, ...(keyof T & string)[]];
const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as Keys<T>;

function digits(phone: string) {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = `212${d.slice(1)}`;
  return d;
}

const input = z
  .object({
    // Anti-spam: "website" is a hidden field people never fill; "elapsed" is the time spent on the form.
    elapsed: z.number().min(0).max(864e5),
    website: z.string().max(200).optional(),
    consent: z.literal(true, { error: "Merci d'accepter l'utilisation de vos données pour traiter la demande." }),
    city: z.string().trim().max(80).optional(),
    email: z
      .string()
      .trim()
      .max(160)
      .optional()
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), "Adresse e-mail invalide."),
    kind: z.enum(keys(INQUIRY_KINDS)),
    message: z.string().trim().max(2000).optional(),
    name: z.string().trim().min(2, "Indiquez votre nom.").max(80, "Nom trop long."),
    phone: z
      .string()
      .trim()
      .max(30)
      .optional()
      .refine((v) => !v || (digits(v).length >= 9 && digits(v).length <= 15), "Numéro de téléphone invalide."),
    preferred_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    preferred_slot: z.enum(keys(SLOTS)).optional(),
    product_id: z.number().int().positive().optional(),
    profile: z.enum(keys(PROFILES)).optional(),
    source: z.string().max(300).optional(),
    variant: z.string().trim().max(160).optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.phone && !v.email) ctx.addIssue({ code: "custom", message: "Indiquez un téléphone ou un e-mail pour que nous puissions vous répondre.", path: ["phone"] });
    if (v.kind === "rdv") {
      if (!v.phone) ctx.addIssue({ code: "custom", message: "Indiquez un téléphone pour confirmer le rendez-vous.", path: ["phone"] });
      if (!v.preferred_date) ctx.addIssue({ code: "custom", message: "Choisissez une date.", path: ["preferred_date"] });
    }
    if (v.kind === "renseignement" && !v.product_id && !(v.message && v.message.length >= 5))
      ctx.addIssue({ code: "custom", message: "Décrivez votre demande en quelques mots.", path: ["message"] });
  });

function clientIp() {
  const fwd = getRequestHeader("x-forwarded-for") ?? getRequestHeader("x-real-ip") ?? "";
  return fwd.split(",")[0]?.trim() || "unknown";
}

/** Public: records a request from the site. Answers with its number only once it is saved. */
export const submitInquiryFn = createServerFn({ method: "POST" })
  .validator(input)
  .handler(async ({ data }) => {
    assertSameOrigin();
    if (data.website) throw new ProError("Envoi refusé. Si vous êtes une personne, réessayez sans remplir le champ caché.");
    if (data.elapsed < 2500) throw new ProError("Envoi trop rapide : vérifiez le formulaire puis renvoyez-le.");
    const today = new Date().toISOString().slice(0, 10);
    if (data.preferred_date) {
      const max = new Date(Date.now() + 180 * 864e5).toISOString().slice(0, 10);
      if (data.preferred_date < today || data.preferred_date > max) throw new ProError("Choisissez une date à partir d'aujourd'hui.");
    }
    if (data.message && (data.message.match(/https?:\/\//g) ?? []).length > 2) throw new ProError("Votre message contient trop de liens.");

    const ipHash = await sha256(`${clientIp()}|${today}`);
    const tooMany = "Trop de demandes envoyées depuis cette connexion. Appelez-nous ou réessayez plus tard.";
    const countFrom = () =>
      first<{ hour: number; day: number }>(
        `SELECT SUM(CASE WHEN created_at >= datetime('now','-1 hour') THEN 1 ELSE 0 END) AS hour, COUNT(*) AS day
         FROM inquiries WHERE ip_hash = ? AND created_at >= datetime('now','-1 day')`,
        ipHash,
      );
    const before = await countFrom();
    if ((before?.hour ?? 0) >= 5 || (before?.day ?? 0) >= 15) throw new ProError(tooMany);

    const phoneKey = data.phone ? digits(data.phone) : null;
    const email = data.email ? data.email.toLowerCase() : null;
    // Same person, same request, a moment ago: answer with the request already saved.
    const dup = await first<{ number: string }>(
      `SELECT number FROM inquiries WHERE kind = ? AND COALESCE(product_id, 0) = ? AND created_at >= datetime('now','-10 minutes')
       AND ((? IS NOT NULL AND phone = ?) OR (? IS NOT NULL AND email = ?)) ORDER BY id DESC LIMIT 1`,
      data.kind, data.product_id ?? 0, data.phone ?? null, data.phone ?? null, email, email,
    );
    if (dup) return { duplicate: true, number: dup.number };

    const product = data.product_id ? productById(data.product_id) : null;
    if (data.product_id && !product) throw new ProError("Ce produit n'est plus au catalogue. Décrivez-le dans le message.");
    const productLabel = product ? `${product.brand} ${product.name} (réf. ${product.ref})` : null;
    const number = await nextNumber("DS");
    const ins = await run(
      `INSERT INTO inquiries (number, kind, name, phone, email, city, profile, product_id, product_label, variant, preferred_date, preferred_slot, message, consent_at, source_url, ip_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?)`,
      number, data.kind, data.name, data.phone ?? null, email, data.city ?? null, data.profile ?? null, product?.id ?? null, productLabel,
      data.variant ?? null, data.preferred_date ?? null, data.preferred_slot ?? null, data.message ?? null, data.source ?? null, ipHash,
    );
    // Counted again once saved: requests sent all at once cannot slip past the limit together.
    const after = await countFrom();
    if ((after?.hour ?? 0) > 5 || (after?.day ?? 0) > 15) {
      await run("UPDATE inquiries SET status = 'spam' WHERE id = ?", ins.id);
      throw new ProError(tooMany);
    }

    // CRM: the person's card (found by phone or e-mail, or created), with a follow-up to do.
    let contactId: number | null = null;
    try {
      const existing = await all<{ id: number; phone: string | null; email: string | null }>(
        "SELECT id, phone, email FROM contacts WHERE merged_into IS NULL AND (email = ? OR phone IS NOT NULL) ORDER BY id DESC LIMIT 5000",
        email ?? "",
      );
      const match = existing.find((c) => (email && c.email === email) || (phoneKey && c.phone && digits(c.phone) === phoneKey));
      const [first_name, ...rest] = data.name.split(/\s+/);
      if (match) {
        contactId = match.id;
        await run(
          "UPDATE contacts SET phone = COALESCE(phone, ?), email = COALESCE(email, ?), city = COALESCE(city, ?), updated_at = datetime('now') WHERE id = ?",
          data.phone ?? null, email, data.city ?? null, match.id,
        );
      } else {
        const c = await run(
          "INSERT INTO contacts (kind, first_name, last_name, email, phone, city, source, status, notes) VALUES (?, ?, ?, ?, ?, ?, 'site', 'prospect', ?)",
          data.profile ?? "particulier", first_name ?? data.name, rest.join(" ") || null, email, data.phone ?? null, data.city ?? null, `Premier contact par le site (${number}).`,
        );
        contactId = c.id;
      }
      const what =
        data.kind === "rdv"
          ? `Demande de rendez-vous ${number} pour le ${data.preferred_date}${data.preferred_slot ? `, ${SLOTS[data.preferred_slot].toLowerCase()}` : ""}.`
          : `Demande de renseignement ${number}${productLabel ? ` : ${productLabel}${data.variant ? `, ${data.variant}` : ""}` : ""}.`;
      await run(
        "INSERT INTO contact_notes (contact_id, kind, body, due_at) VALUES (?, ?, ?, ?)",
        contactId,
        data.kind === "rdv" ? "rdv" : "note",
        `${what}${data.message ? `\n« ${data.message} »` : ""}`,
        data.kind === "rdv" ? (data.preferred_date ?? today) : today,
      );
      await run("UPDATE inquiries SET contact_id = ? WHERE id = ?", contactId, ins.id);
    } catch (e) {
      console.error("[inquiry] CRM link failed", e);
    }

    const label = INQUIRY_KINDS[data.kind];
    await notify(
      { admin: true },
      `${label} : ${data.name}`,
      [productLabel, data.preferred_date ? `le ${data.preferred_date}` : null, data.phone].filter(Boolean).join(" · "),
      `/pro/admin/demandes-site?ouvrir=${ins.id}`,
    );

    // E-mails (when Brevo is configured). The request is already saved whatever happens here.
    if (mailReady()) {
      const c = homeContent();
      const lines = [
        `${label} n° ${number}`,
        `Nom : ${data.name}`,
        data.phone ? `Téléphone : ${data.phone}` : null,
        email ? `E-mail : ${email}` : null,
        data.city ? `Ville : ${data.city}` : null,
        data.profile ? `Profil : ${PROFILES[data.profile]}` : null,
        productLabel ? `Produit : ${productLabel}${data.variant ? `, ${data.variant}` : ""}` : null,
        data.preferred_date ? `Date souhaitée : ${data.preferred_date}${data.preferred_slot ? `, ${SLOTS[data.preferred_slot]}` : ""}` : null,
        data.message ? `Message :\n${data.message}` : null,
      ].filter(Boolean);
      const internal = await sendMail({
        replyTo: email ? { email, name: data.name } : undefined,
        subject: `[Site] ${label} ${number} : ${data.name}`,
        text: `${lines.join("\n")}\n\nÀ traiter dans le back-office : https://glamlighting.ma/pro/admin/demandes-site`,
        to: [{ email: c.email || "contact@glamlighting.ma", name: "GLAM lighting" }],
      });
      // The acknowledgement carries none of the words typed in the form (name, message, city…), and one address
      // receives at most two a day: the form cannot be used to send someone else's text from the shop's address.
      let ack = false;
      const sentTo = email
        ? await first<{ n: number }>("SELECT COUNT(*) AS n FROM inquiries WHERE email = ? AND ack_sent = 1 AND created_at >= datetime('now','-1 day')", email)
        : null;
      if (email && (sentTo?.n ?? 0) < 2)
        ack = await sendMail({
          subject: `GLAM lighting : nous avons bien reçu votre demande ${number}`,
          text: [
            "Bonjour,",
            "",
            data.kind === "rdv"
              ? "Nous avons bien reçu votre demande de rendez-vous au showroom. Un conseiller vous appelle pour la confirmer."
              : "Nous avons bien reçu votre demande. Un conseiller vous répond dans les meilleurs délais.",
            "",
            `${label} n° ${number}`,
            productLabel ? `Produit : ${productLabel}` : null,
            data.preferred_date ? `Date souhaitée : ${data.preferred_date}${data.preferred_slot ? `, ${SLOTS[data.preferred_slot]}` : ""}` : null,
            "",
            `GLAM lighting · ${c.address.replace(/\n/g, ", ")} · ${c.phone}`,
            "Vous recevez ce message parce que vous avez rempli un formulaire sur glamlighting.ma.",
          ]
            .filter((l) => l !== null)
            .join("\n"),
          to: [{ email }],
        });
      await run("UPDATE inquiries SET notify_sent = ?, ack_sent = ? WHERE id = ?", internal ? 1 : 0, ack ? 1 : 0, ins.id);
      return { ackSent: ack, duplicate: false, number };
    }
    return { ackSent: false, duplicate: false, number };
  });

/* ---------- back-office ---------- */

export const inquiriesFn = createServerFn({ method: "GET" })
  .validator(z.object({ status: z.string().max(20).optional() }))
  .handler(async ({ data }) => {
    await requireStaff("crm");
    const rows = await all<{
      id: number; number: string; kind: string; status: string; name: string; phone: string | null; email: string | null; city: string | null; profile: string | null;
      product_id: number | null; product_label: string | null; variant: string | null; preferred_date: string | null; preferred_slot: string | null; message: string | null;
      source_url: string | null; contact_id: number | null; ack_sent: number; notify_sent: number; notes: string | null; created_at: string; handler: string | null; handled_at: string | null;
    }>(
      `SELECT i.*, u.first_name || ' ' || u.last_name AS handler FROM inquiries i LEFT JOIN users u ON u.id = i.handled_by
       WHERE (? IS NULL AND i.status != 'spam') OR i.status = ? ORDER BY i.id DESC LIMIT 300`,
      data.status ?? null,
      data.status ?? null,
    );
    const counts = await all<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM inquiries GROUP BY status");
    return {
      counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) as Record<string, number>,
      mail: mailReady(),
      rows: rows.map((r) => ({ ...r, slug: r.product_id ? (productById(r.product_id)?.slug ?? null) : null })),
    };
  });

export const updateInquiryFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number().int().positive(), notes: z.string().max(2000).optional(), status: z.enum(keys(INQUIRY_STATUS)) }))
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("crm", "edit");
    const r = await run(
      "UPDATE inquiries SET status = ?, notes = COALESCE(?, notes), handled_by = ?, handled_at = datetime('now'), updated_at = datetime('now') WHERE id = ?",
      data.status,
      data.notes ?? null,
      me.id,
      data.id,
    );
    if (!r.changes) throw new ProError("Demande introuvable.", "notfound");
    await audit(me, "crm", `Demande du site : ${INQUIRY_STATUS[data.status]}`, `#${data.id}`);
    return { ok: true };
  });
