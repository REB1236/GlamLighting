/**
 * E-mails sent through the GLAM Brevo account (domain glamlighting.ma, already authenticated in Brevo).
 * Active only when BREVO_API_KEY is set in Vercel; otherwise nothing is sent and the caller knows it.
 */
export function mailReady() {
  return Boolean(process.env.BREVO_API_KEY);
}

export async function sendMail(o: { to: { email: string; name?: string }[]; subject: string; text: string; replyTo?: { email: string; name?: string } }) {
  const key = process.env.BREVO_API_KEY;
  if (!key) return false;
  const sender = { email: process.env.MAIL_FROM || "contact@glamlighting.ma", name: "GLAM lighting" };
  try {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      body: JSON.stringify({ replyTo: o.replyTo, sender, subject: o.subject, textContent: o.text, to: o.to }),
      headers: { accept: "application/json", "api-key": key, "content-type": "application/json" },
      method: "POST",
    });
    if (!r.ok) console.error("[mail]", r.status, (await r.text().catch(() => "")).slice(0, 300));
    return r.ok;
  } catch (e) {
    console.error("[mail]", e);
    return false;
  }
}
