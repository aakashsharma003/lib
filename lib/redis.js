import { Redis } from "@upstash/redis";

/**
 * Shared Upstash client, tuned so Redis can never make the app slow:
 *  - 1.5s timeout per request and at most one quick retry (the SDK default is
 *    5 retries with exponential backoff, which adds 10-30s per call when Redis is down).
 *  - Circuit breaker: after a failure, Redis is skipped for 30s and callers use
 *    their fallback (in-memory cache / fail-open rate limiting).
 */
const client =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
        retry: { retries: 1, backoff: () => 50 },
        signal: () => AbortSignal.timeout(1500),
      })
    : null;

let downUntil = 0;

export function redisAvailable() {
  return !!client && Date.now() >= downUntil;
}

export function reportRedisFailure(err) {
  if (Date.now() >= downUntil) {
    console.warn(`[redis] unavailable, bypassing for 30s: ${err?.message || err}`);
  }
  downUntil = Date.now() + 30_000;
}

/** Run fn(client); returns `fallback` if Redis is missing, tripped, or the call fails. */
export async function withRedis(fn, fallback = null) {
  if (!redisAvailable()) return fallback;
  try {
    return await fn(client);
  } catch (err) {
    reportRedisFailure(err);
    return fallback;
  }
}

export default client;
