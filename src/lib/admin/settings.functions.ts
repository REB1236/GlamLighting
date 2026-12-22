import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { assertSameOrigin, audit, requireStaff } from "../pro/auth.server";
import { all, first } from "../pro/db.server";
import { recentHealth } from "../site/health.server";
import { companySettings, saveCompanySettings } from "./settings.server";

export const settingsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireStaff("settings");
  const [s, counts, lastCron, health] = await Promise.all([
    companySettings(),
    first<{ products: number; stock: number; sales: number; contacts: number; users: number; media: number }>(
      `SELECT (SELECT COUNT(*) FROM product_overrides) AS products, (SELECT COUNT(*) FROM stock_items) AS stock, (SELECT COUNT(*) FROM sales) AS sales,
              (SELECT COUNT(*) FROM contacts WHERE merged_into IS NULL) AS contacts, (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM journal_media) AS media`,
    ),
    first<{ value: string }>("SELECT value FROM settings WHERE key = 'cron_last_run'"),
    recentHealth(),
  ]);
  return {
    counts,
    settings: s,
    status: {
      ai: health.claude,
      mail: health.brevo,
      checkedAt: health.checkedAt,
      cron: Boolean(process.env.CRON_SECRET),
      cronLast: lastCron?.value ?? null,
      database: true,
      region: process.env.VERCEL_REGION ?? null,
      storage: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    },
  };
});

const str = (max: number) => z.string().max(max);

export const saveSettingsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      address: str(300),
      autoFollowUpDays: z.number().int().min(1).max(90).nullable(),
      autoLowStock: z.boolean(),
      city: str(80),
      cnss: str(40),
      currency: z.string().regex(/^[A-Z]{3}$/),
      defaultMinQty: z.number().int().min(0).max(1000).nullable(),
      email: str(160),
      form: str(40),
      ice: str(40),
      if: str(40),
      invoiceFooter: str(600),
      legalName: str(160),
      patente: str(40),
      phone: str(40),
      quoteValidityDays: z.number().int().min(1).max(365),
      rc: str(40),
      tradeName: str(120),
      vat: z.number().min(0).max(30),
      website: str(160),
    }),
  )
  .handler(async ({ data }) => {
    assertSameOrigin();
    const me = await requireStaff("settings", "edit");
    await saveCompanySettings(data);
    await audit(me, "settings", "Paramètres modifiés");
    return { ok: true };
  });

const TABLES = [
  "contacts", "contact_notes", "suppliers", "stock_items", "stock_moves", "purchases", "purchase_lines", "sales", "sale_lines", "expenses", "campaigns",
  "companies", "advisors", "projects", "project_spaces", "project_items", "quotes", "quote_lines", "orders", "order_events", "service_requests",
  "documents", "pro_prices", "tiers", "offers", "product_overrides", "site_content", "journal_categories", "journal_authors", "journal_dossiers",
  "journal_articles", "journal_article_products", "journal_media", "newsletter_subscribers", "audit_log",
] as const;

/** Full copy of the business data (without passwords or sessions), to keep a backup. */
export const backupFn = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireStaff("settings", "edit");
  type Row = Record<string, string | number | null>;
  const out: Record<string, Row[]> = {};
  for (const t of TABLES) {
    try {
      out[t] = await all<Row>(`SELECT * FROM ${t}`);
    } catch {
      out[t] = [];
    }
  }
  out.users = await all<Row>("SELECT id, email, first_name, last_name, job_title, phone, company_id, role, status, created_at, validated_at, last_login_at FROM users");
  await audit(me, "settings", "Sauvegarde téléchargée");
  return { created_at: new Date().toISOString(), data: out, site: "GLAM lighting" };
});
