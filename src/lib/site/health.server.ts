import { first, run } from "../pro/db.server";

/**
 * Live check of the outside services the site depends on. Called every morning by the cron (which also
 * keeps the Brevo key alive: Brevo disables a key after 90 days without any call) and when the
 * manager opens Paramètres (cached 10 minutes).
 */
export type ServiceState = "ok" | "refused" | "absent" | "unreachable";
export type Health = { brevo: ServiceState; claude: ServiceState; checkedAt: string };

async function probe(url: string, headers: Record<string, string>): Promise<ServiceState> {
  try {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    if (r.ok) return "ok";
    return r.status === 401 || r.status === 403 ? "refused" : "unreachable";
  } catch {
    return "unreachable";
  }
}

export async function checkServices(): Promise<Health> {
  const brevoKey = process.env.BREVO_API_KEY;
  const claudeKey = process.env.ANTHROPIC_API_KEY;
  const [brevo, claude] = await Promise.all([
    brevoKey
      ? probe("https://api.brevo.com/v3/smtp/statistics/aggregatedReport?days=1", { accept: "application/json", "api-key": brevoKey })
      : Promise.resolve<ServiceState>("absent"),
    claudeKey
      ? probe("https://api.anthropic.com/v1/models?limit=1", { "anthropic-version": "2023-06-01", "x-api-key": claudeKey })
      : Promise.resolve<ServiceState>("absent"),
  ]);
  const h: Health = { brevo, checkedAt: new Date().toISOString(), claude };
  await run(
    "INSERT INTO settings (key, value) VALUES ('service_health', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    JSON.stringify(h),
  );
  return h;
}

/** Last check if recent enough, otherwise a fresh one. */
export async function recentHealth(maxAgeMs = 10 * 60_000): Promise<Health> {
  const row = await first<{ value: string }>("SELECT value FROM settings WHERE key = 'service_health'");
  if (row) {
    try {
      const h = JSON.parse(row.value) as Health;
      const keysNow = { brevo: Boolean(process.env.BREVO_API_KEY), claude: Boolean(process.env.ANTHROPIC_API_KEY) };
      const sameKeys = (h.brevo !== "absent") === keysNow.brevo && (h.claude !== "absent") === keysNow.claude;
      if (sameKeys && Date.now() - Date.parse(h.checkedAt) < maxAgeMs) return h;
    } catch {
      /* fresh check below */
    }
  }
  return checkServices();
}
