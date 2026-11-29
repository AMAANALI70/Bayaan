// Production: point the Telegram bot at the deployed webhook.
// Usage: node scripts/set-webhook.mjs https://your-app.vercel.app
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
try {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

const base = process.argv[2];
const token = process.env.TELEGRAM_BOT_TOKEN;
if (!base || !token) {
  console.error("Usage: node scripts/set-webhook.mjs https://your-app.vercel.app  (TELEGRAM_BOT_TOKEN in .env.local)");
  process.exit(1);
}
const body = { url: `${base.replace(/\/$/, "")}/api/telegram/webhook` };
// same rule as lib/telegramSecret.ts: secrets with characters Telegram rejects become their SHA-256 hex
const raw = process.env.TELEGRAM_WEBHOOK_SECRET;
if (raw) body.secret_token = /^[A-Za-z0-9_-]{1,256}$/.test(raw) ? raw : createHash("sha256").update(raw).digest("hex");
const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
}).then((r) => r.json());
console.log(res);
