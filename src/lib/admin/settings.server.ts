import { first, run } from "../pro/db.server";
import { DEFAULT_VAT } from "./options";

export interface CompanySettings {
  legalName: string;
  tradeName: string;
  form: string;
  ice: string;
  rc: string;
  if: string;
  patente: string;
  cnss: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  website: string;
  vat: number;
  currency: string;
  quoteValidityDays: number;
  defaultMinQty: number | null;
  autoLowStock: boolean;
  autoFollowUpDays: number | null;
  invoiceFooter: string;
}

export const DEFAULT_COMPANY: CompanySettings = {
  address: "20 rue du 16 Novembre, Agdal",
  autoFollowUpDays: 7,
  autoLowStock: true,
  city: "Rabat",
  cnss: "",
  currency: "MAD",
  defaultMinQty: null,
  email: "",
  form: "",
  ice: "",
  if: "",
  invoiceFooter: "",
  legalName: "",
  patente: "",
  phone: "",
  quoteValidityDays: 30,
  rc: "",
  tradeName: "GLAM lighting",
  vat: DEFAULT_VAT,
  website: "",
};

export async function companySettings(): Promise<CompanySettings> {
  const r = await first<{ value: string }>("SELECT value FROM settings WHERE key = 'company'");
  if (!r) return DEFAULT_COMPANY;
  try {
    return { ...DEFAULT_COMPANY, ...(JSON.parse(r.value) as Partial<CompanySettings>) };
  } catch {
    return DEFAULT_COMPANY;
  }
}

export async function saveCompanySettings(s: CompanySettings) {
  await run("INSERT INTO settings (key, value) VALUES ('company', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify(s));
  await run(
    "INSERT INTO settings (key, value) VALUES ('auto_low_stock', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    s.autoLowStock ? "1" : "0",
  );
}
