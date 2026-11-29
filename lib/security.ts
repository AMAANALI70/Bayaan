/**
 * Small security helpers shared by middleware (edge) and API routes (node).
 * Uses only Web Crypto, so it runs in both runtimes.
 */

const enc = new TextEncoder();

/** Cookie value for the access gate: a hash of the code, never the code itself. */
export async function accessToken(code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(`bayaan-access:v1:${code}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time string comparison (avoids leaking how many characters matched). */
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/**
 * Client IP for rate limiting.
 * The first X-Forwarded-For entry is written by the client, so a script could fake a new IP on every
 * request. Headers set by the edge proxy are preferred (Cloudflare, which sits in front of Render, sets
 * cf-connecting-ip and overwrites any fake one). CLIENT_IP_HEADER can name a different trusted header.
 * The daily budget in lib/budget.ts still caps total spend even if an IP is faked.
 */
export function clientIp(req: Request): string {
  const h = req.headers;
  const custom = process.env.CLIENT_IP_HEADER;
  const trusted = (custom && h.get(custom)) || h.get("cf-connecting-ip") || h.get("true-client-ip");
  if (trusted) return trusted.split(",")[0].trim();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

// ---------- in-memory fixed-window rate limiter (one Render instance, so memory is enough) ----------
type Bucket = { count: number; reset: number };
const g = globalThis as unknown as { __bayaanRate?: Map<string, Bucket> };
const buckets = g.__bayaanRate ?? (g.__bayaanRate = new Map());

/** Returns true when the caller is over `limit` requests per `windowMs` for this `name`. */
export function rateLimited(req: Request, name: string, limit: number, windowMs = 60_000): boolean {
  const now = Date.now();
  if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k);
  const key = `${name}:${clientIp(req)}`;
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return false;
  }
  b.count++;
  return b.count > limit;
}

export function tooMany() {
  return Response.json({ error: "Too many requests. Please wait a minute and try again." }, { status: 429 });
}

/**
 * Officer PIN check for the simulated portal.
 * - PIN set: header must match.
 * - PIN not set: allowed only in local development; in production the officer desk stays locked.
 */
export function officerAuth(req: Request): Response | null {
  if (rateLimited(req, "officer", 30)) return tooMany();
  const pin = process.env.PORTAL_OFFICER_PIN;
  if (!pin) {
    if (process.env.NODE_ENV === "production") {
      return Response.json({ error: "Officer desk is locked: PORTAL_OFFICER_PIN is not set on the server." }, { status: 503 });
    }
    return null;
  }
  if (!safeEqual(req.headers.get("x-officer-pin") ?? "", pin)) {
    return Response.json({ error: "Invalid officer PIN" }, { status: 401 });
  }
  return null;
}

/** True when the request carries the officer PIN (or no PIN is needed: local development without one). */
export function hasOfficerPin(req: Request): boolean {
  const pin = process.env.PORTAL_OFFICER_PIN;
  if (!pin) return process.env.NODE_ENV !== "production";
  return safeEqual(req.headers.get("x-officer-pin") ?? "", pin);
}

/** Only allow same-site relative paths as a post-login redirect (blocks //evil.com and https://evil.com). */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}
