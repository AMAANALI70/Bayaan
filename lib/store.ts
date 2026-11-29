import "server-only";
import { promises as fs } from "fs";
import path from "path";
import type { CaseRecord } from "./types";

/**
 * Case storage — exactly one backend is active:
 * - UPSTASH_REDIS_REST_URL/TOKEN set (Render, any host without a persistent disk): Upstash Redis via REST.
 *   (KV_REST_API_URL/TOKEN, the names Vercel's marketplace uses, also work.)
 * - Not set (local dev, docker compose with its volume): a JSON file in .data/.
 */

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const useRedis = Boolean(REDIS_URL && REDIS_TOKEN);

async function redis<T = unknown>(cmd: (string | number)[]): Promise<T> {
  const res = await fetch(REDIS_URL!, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis error ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { result: T; error?: string };
  if (data.error) throw new Error(`Redis error: ${data.error}`);
  return data.result;
}

// ---------- local file fallback ----------
const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "db.json");
type Db = { cases: Record<string, CaseRecord> };
let writeChain: Promise<void> = Promise.resolve();

async function readDb(): Promise<Db> {
  try {
    return JSON.parse(await fs.readFile(DB_FILE, "utf8")) as Db;
  } catch {
    return { cases: {} };
  }
}
async function writeDb(db: Db) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(db, null, 2));
  await fs.rename(tmp, DB_FILE);
}

// ---------- public API ----------
export async function getCase(id: string): Promise<CaseRecord | null> {
  const key = id.trim().toUpperCase();
  if (useRedis) {
    const raw = await redis<string | null>(["GET", `case:${key}`]);
    return raw ? (JSON.parse(raw) as CaseRecord) : null;
  }
  const db = await readDb();
  return db.cases[key] ?? null;
}

export async function saveCase(c: CaseRecord): Promise<void> {
  c.updatedAt = Date.now();
  if (useRedis) {
    await redis(["SET", `case:${c.id}`, JSON.stringify(c)]);
    await redis(["ZADD", "cases", c.createdAt, c.id]);
    return;
  }
  writeChain = writeChain.then(async () => {
    const db = await readDb();
    db.cases[c.id] = c;
    await writeDb(db);
  });
  await writeChain;
}

export async function listCases(limit = 100): Promise<CaseRecord[]> {
  if (useRedis) {
    const ids = await redis<string[]>(["ZREVRANGE", "cases", 0, limit - 1]);
    if (!ids.length) return [];
    const raws = await redis<(string | null)[]>(["MGET", ...ids.map((i) => `case:${i}`)]);
    return raws.filter(Boolean).map((r) => JSON.parse(r!) as CaseRecord);
  }
  const db = await readDb();
  return Object.values(db.cases)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newCaseId(): string {
  // cryptographically random (Math.random is predictable); 32 letters = 5 bits, so `& 31` has no bias
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let s = "";
  for (const b of bytes) s += ALPHABET[b & 31];
  return `BAY-${s}`;
}

export const storageMode = useRedis ? "redis" : "file";

// ---------- small key-value (traces for the pipeline dashboard) ----------
const mem = (globalThis as unknown as { __bayaanKv?: Map<string, string> }).__bayaanKv ?? new Map<string, string>();
(globalThis as unknown as { __bayaanKv?: Map<string, string> }).__bayaanKv = mem;

export async function kvSet(key: string, value: unknown, ttlSeconds = 3600): Promise<void> {
  const raw = JSON.stringify(value);
  mem.set(key, raw);
  if (useRedis) await redis(["SET", `kv:${key}`, raw, "EX", ttlSeconds]).catch(() => {});
}

/** Atomic counter (daily budgets). Shared through Redis when configured, else per server process. */
export async function kvIncr(key: string, ttlSeconds: number): Promise<number> {
  if (useRedis) {
    try {
      const n = await redis<number>(["INCR", `kv:${key}`]);
      if (n === 1) await redis(["EXPIRE", `kv:${key}`, ttlSeconds]);
      return n;
    } catch {
      /* fall back to memory */
    }
  }
  const n = Number(mem.get(key) ?? "0") + 1;
  mem.set(key, String(n));
  return n;
}

export async function kvGet<T>(key: string): Promise<T | null> {
  if (useRedis) {
    const raw = await redis<string | null>(["GET", `kv:${key}`]).catch(() => null);
    if (raw) return JSON.parse(raw) as T;
  }
  const raw = mem.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}
