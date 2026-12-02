import { withRedis } from "./redis";

/**
 * Low-level YouTube Data API client (server only).
 *
 * - Key pool: set YOUTUBE_API_KEYS="key1,key2,key3" (each Google Cloud project has its
 *   own 10k units/day). Falls back to YOUTUBE_API_KEY, then the legacy NEXT_PUBLIC_ key.
 * - When a key returns quotaExceeded it is parked until YouTube's daily reset
 *   (midnight Pacific) and the request is transparently retried with the next key.
 * - Tracks units spent per day in Redis (yt:units:<date>) so you can watch usage.
 */

const API_URL =
  process.env.YOUTUBE_API_URL ||
  process.env.NEXT_PUBLIC_YOUTUBE_API_URL ||
  "https://www.googleapis.com/youtube/v3";

const KEYS = (
  process.env.YOUTUBE_API_KEYS ||
  process.env.YOUTUBE_API_KEY ||
  process.env.NEXT_PUBLIC_YOUTUBE_API_KEY ||
  ""
)
  .split(",")
  .map((k) => k.trim())
  .filter(Boolean);

const QUOTA_REASONS = new Set(["quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded"]);
const exhaustedLocal = new Map(); // keyIndex -> until (ms)
let cursor = 0;

export class YouTubeQuotaError extends Error {
  constructor() {
    super("All YouTube API keys are out of quota");
    this.name = "YouTubeQuotaError";
  }
}

function ptDate() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
}

function secondsUntilQuotaReset() {
  const now = new Date();
  const pt = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const next = new Date(pt);
  next.setHours(24, 0, 0, 0);
  return Math.max(60, Math.ceil((next - pt) / 1000));
}

const exhaustedKey = (i) => `yt:exhausted:${ptDate()}:${KEYS[i].slice(-6)}`;

async function isExhausted(i) {
  const until = exhaustedLocal.get(i);
  if (until && until > Date.now()) return true;
  const flag = await withRedis((r) => r.get(exhaustedKey(i)), null);
  if (flag) exhaustedLocal.set(i, Date.now() + 5 * 60 * 1000);
  return !!flag;
}

async function markExhausted(i) {
  const ttl = secondsUntilQuotaReset();
  exhaustedLocal.set(i, Date.now() + ttl * 1000);
  console.warn(`[youtube] key #${i} out of quota, parked for ${ttl}s`);
  await withRedis((r) => r.set(exhaustedKey(i), 1, { ex: ttl }));
}

function trackUnits(cost) {
  const key = `yt:units:${ptDate()}`;
  withRedis((r) => r.pipeline().incrby(key, cost).expire(key, 3 * 86400).exec());
}

/**
 * Call a YouTube Data API endpoint.
 * @param {string} endpoint e.g. "search" | "videos"
 * @param {Record<string,string|number>} params
 * @param {number} cost quota units (search = 100, videos.list = 1)
 */
export async function ytFetch(endpoint, params, cost = 1) {
  if (!KEYS.length) throw new Error("No YouTube API key configured");

  const start = cursor++ % KEYS.length;
  for (let n = 0; n < KEYS.length; n++) {
    const i = (start + n) % KEYS.length;
    if (await isExhausted(i)) continue;

    const qs = new URLSearchParams({ ...params, key: KEYS[i] });
    const res = await fetch(`${API_URL}/${endpoint}?${qs}`, { cache: "no-store" });

    if (res.ok) {
      trackUnits(cost);
      return res.json();
    }

    const body = await res.json().catch(() => ({}));
    const reason = body?.error?.errors?.[0]?.reason;
    if (res.status === 403 && QUOTA_REASONS.has(reason)) {
      await markExhausted(i);
      continue;
    }
    throw new Error(`YouTube ${endpoint} failed: ${res.status} ${reason || ""}`.trim());
  }
  throw new YouTubeQuotaError();
}
