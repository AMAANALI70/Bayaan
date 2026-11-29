// Local-dev Telegram bridge: long-polls Telegram and forwards updates to the
// Next.js webhook route, so the bot works on localhost without a public URL.
// Usage: npm run bot   (needs TELEGRAM_BOT_TOKEN in .env.local, dev server running)
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

function loadEnv() {
  try {
    for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {}
}
loadEnv();

const token = process.env.TELEGRAM_BOT_TOKEN;
const target = process.env.LOCAL_WEBHOOK_URL || "http://localhost:3000/api/telegram/webhook";
// same rule as lib/telegramSecret.ts: secrets with characters Telegram rejects become their SHA-256 hex
const rawSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
const secret = !rawSecret ? undefined : /^[A-Za-z0-9_-]{1,256}$/.test(rawSecret) ? rawSecret : createHash("sha256").update(rawSecret).digest("hex");
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN missing in .env.local");
  process.exit(1);
}

const api = (m, body) =>
  fetch(`https://api.telegram.org/bot${token}/${m}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  }).then((r) => r.json());

// polling and webhooks are mutually exclusive — remove any webhook first
await api("deleteWebhook", { drop_pending_updates: false });
const me = await api("getMe");
console.log(`🤖 Polling as @${me.result?.username} → forwarding to ${target}`);

let offset = 0;
for (;;) {
  try {
    const res = await api("getUpdates", { offset, timeout: 30 });
    for (const u of res.result ?? []) {
      offset = u.update_id + 1;
      console.log("←", u.message?.chat?.id, u.message?.text);
      await fetch(target, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(secret ? { "x-telegram-bot-api-secret-token": secret } : {}),
        },
        body: JSON.stringify(u),
      }).catch((e) => console.error("forward failed:", e.message));
    }
  } catch (e) {
    console.error("poll error:", e.message);
    await new Promise((r) => setTimeout(r, 3000));
  }
}
