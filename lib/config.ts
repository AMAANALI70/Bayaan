import "server-only";

/** Which services are configured. Booleans only — never the keys themselves. */
export function keyStatus() {
  const sarvam = Boolean(process.env.SARVAM_API_KEY);
  const groq = Boolean(process.env.GROQ_API_KEY);
  return {
    sarvam,
    groq,
    telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    // set by instrumentation.ts at startup: true once Telegram accepted this server's webhook
    telegramWebhook: (globalThis as unknown as { __bayaanWebhook?: boolean }).__bayaanWebhook ?? false,
    redis: Boolean((process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL) && (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN)),
    // speech-to-text and the AI both work with either Sarvam or Groq
    ready: sarvam || groq,
  };
}
