/**
 * The secret Telegram echoes back in the x-telegram-bot-api-secret-token header.
 * Telegram only accepts 1-256 characters of A-Z a-z 0-9 _ -, but generated secrets (Render's
 * generateValue) can contain + / =. Such a value is turned into its SHA-256 hex, which is valid
 * and stays secret. scripts/set-webhook.mjs and scripts/telegram-poll.mjs use the same rule.
 * Web Crypto only, so it also compiles where instrumentation.ts is built for the edge runtime.
 */
export async function telegramSecret(): Promise<string | undefined> {
  const raw = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!raw) return undefined;
  if (/^[A-Za-z0-9_-]{1,256}$/.test(raw)) return raw;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
