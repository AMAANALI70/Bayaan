import "server-only";

/** Circuit breaker: when Sarvam says "no credits"/auth error, skip it for a while instead of failing every call. */
let blockedUntil = 0;
let lastReason = "";

export function sarvamAvailable() {
  return Boolean(process.env.SARVAM_API_KEY) && process.env.SARVAM_DISABLED !== "1" && Date.now() > blockedUntil;
}

export function reportSarvamFailure(status: number, body: string) {
  if (status === 401 || status === 402 || status === 403 || /insufficient_quota|No credits/i.test(body)) {
    blockedUntil = Date.now() + 10 * 60_000;
    lastReason = `${status}: ${body.slice(0, 120)}`;
    console.warn(`[sarvam] disabled for 10 min → ${lastReason}`);
  }
}

export function sarvamStatus() {
  return { available: sarvamAvailable(), lastReason };
}
