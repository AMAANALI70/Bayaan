/**
 * Runs once when the server starts.
 * Points the Telegram bot at this deployment's webhook, so nobody has to run scripts/set-webhook.mjs
 * by hand (and the bot token never leaves the server). Only for a public https URL: local runs on
 * http://localhost keep using scripts/telegram-poll.mjs. Set TELEGRAM_AUTO_WEBHOOK=off to disable.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const base = process.env.NEXT_PUBLIC_APP_URL;
  if (!token || !base?.startsWith("https://") || process.env.TELEGRAM_AUTO_WEBHOOK === "off") return;

  const status = globalThis as unknown as { __bayaanWebhook?: boolean };
  const body: Record<string, unknown> = {
    url: `${base.replace(/\/$/, "")}/api/telegram/webhook`,
    allowed_updates: ["message"],
  };
  if (process.env.TELEGRAM_WEBHOOK_SECRET) body.secret_token = process.env.TELEGRAM_WEBHOOK_SECRET;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json()) as { ok?: boolean; description?: string };
    status.__bayaanWebhook = Boolean(data.ok);
    console.log(`[telegram] webhook ${data.ok ? "set" : "NOT set"} -> ${body.url}${data.ok ? "" : ` (${data.description})`}`);
  } catch (e) {
    status.__bayaanWebhook = false;
    console.error("[telegram] webhook setup failed:", (e as Error).message);
  }
}
