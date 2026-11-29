/**
 * Server start-up, Node.js runtime only (loaded by instrumentation.ts).
 *
 * 1. Outgoing connections: Node tries IPv6 and IPv4 addresses one after another with only 250 ms
 *    each ("happy eyeballs"). On Render that regularly ends in `fetch failed` / AggregateError
 *    ETIMEDOUT for api.telegram.org. Prefer IPv4 and give each attempt more time.
 *
 * 2. Points the Telegram bot at this deployment's webhook, so nobody has to run
 *    scripts/set-webhook.mjs by hand (and the bot token never leaves the server). Only for a
 *    public https URL: local runs on http://localhost keep using scripts/telegram-poll.mjs.
 *    Set TELEGRAM_AUTO_WEBHOOK=off to disable. Runs in the background with retries, so startup
 *    never waits on Telegram.
 */
import dns from "node:dns";
import net from "node:net";
import { telegramSecret } from "./lib/telegramSecret";

dns.setDefaultResultOrder("ipv4first");
net.setDefaultAutoSelectFamilyAttemptTimeout(2_000);

const token = process.env.TELEGRAM_BOT_TOKEN;
const base = process.env.NEXT_PUBLIC_APP_URL;
if (token && base?.startsWith("https://") && process.env.TELEGRAM_AUTO_WEBHOOK !== "off") {
  void setWebhook(token, base);
}

async function setWebhook(token: string, base: string) {
  const status = globalThis as unknown as { __bayaanWebhook?: boolean };
  const body: Record<string, unknown> = {
    url: `${base.replace(/\/$/, "")}/api/telegram/webhook`,
    allowed_updates: ["message"],
  };
  const secret = await telegramSecret();
  if (secret) body.secret_token = secret;

  const delays = [0, 3_000, 10_000, 30_000, 60_000, 120_000];
  for (const [i, wait] of delays.entries()) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json()) as { ok?: boolean; description?: string };
      status.__bayaanWebhook = Boolean(data.ok);
      console.log(`[telegram] webhook ${data.ok ? "set" : "NOT set"} -> ${body.url}${data.ok ? "" : ` (${data.description})`}`);
      return; // Telegram answered: a refusal (bad token etc.) will not change by retrying
    } catch (e) {
      const err = e as Error & { cause?: { code?: string; message?: string } };
      const why = err.cause?.code || err.cause?.message || err.message;
      console.error(`[telegram] webhook attempt ${i + 1}/${delays.length} failed: ${why}`);
    }
  }
  status.__bayaanWebhook = false;
}
