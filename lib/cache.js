import { after } from "next/server";
import { withRedis } from "./redis";

/**
 * Two-tier stale-while-revalidate cache (in-memory L1 + Upstash Redis L2).
 *
 * - fresh: seconds a value is served without touching the loader.
 * - stale: seconds a value is kept around after that. A stale value is returned
 *          immediately while a refresh runs in the background, and is also the
 *          fallback when the loader fails (e.g. YouTube quota exhausted).
 * - Concurrent misses for the same key share one loader call (request coalescing),
 *   so a burst of users searching the same thing costs one upstream request.
 */

const MEM_MAX = 500;
const mem = new Map(); // key -> { v, t }
const inflight = new Map(); // key -> Promise

function memGet(key) {
  const hit = mem.get(key);
  if (!hit) return null;
  // refresh LRU position
  mem.delete(key);
  mem.set(key, hit);
  return hit;
}

function memSet(key, entry) {
  mem.set(key, entry);
  if (mem.size > MEM_MAX) mem.delete(mem.keys().next().value);
}

const redisGet = (key) => withRedis((r) => r.get(key), null);
const redisSet = (key, entry, ttl) => withRedis((r) => r.set(key, entry, { ex: ttl }));

function load(key, loader, fresh, stale) {
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    try {
      const v = await loader();
      const entry = { v, t: Date.now() };
      memSet(key, entry);
      await redisSet(key, entry, fresh + stale);
      return v;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

function runInBackground(task) {
  try {
    // Keeps the serverless function alive until the refresh finishes.
    after(task);
  } catch {
    task().catch(() => {});
  }
}

export async function cached(key, { fresh, stale = 0 }, loader) {
  let entry = memGet(key);
  if (!entry) {
    entry = await redisGet(key);
    if (entry) memSet(key, entry);
  }

  if (entry) {
    const age = (Date.now() - entry.t) / 1000;
    if (age < fresh) return entry.v;
    if (age < fresh + stale) {
      runInBackground(() => load(key, loader, fresh, stale).catch(() => {}));
      return entry.v;
    }
  }

  try {
    return await load(key, loader, fresh, stale);
  } catch (e) {
    if (entry) return entry.v; // last-resort: serve expired data instead of failing
    throw e;
  }
}
