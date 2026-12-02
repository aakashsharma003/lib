/**
 * YouTube content service — SERVER ONLY.
 *
 * Import this only from server components / route handlers. Client components talk
 * to it through /api/youtube/* so every user shares the same cache and the API key
 * never ships to the browser.
 *
 * Quota strategy (search = 100 units, videos.list = 1 unit, 10k units/day per key):
 *   1. Every result is cached in memory + Redis with stale-while-revalidate, so popular
 *      queries are fetched from YouTube at most once per freshness window across all users.
 *   2. Concurrent identical requests are coalesced into one upstream call.
 *   3. Queries are normalized ("React  Hooks" == "react hooks") to maximize cache hits.
 *   4. When quota runs out, stale data is served instead of an error, and the key pool rotates.
 *   5. Search suggestions come from Google's free suggest endpoint (0 units).
 */
import { askOpenAI } from "./openAI";
import { cached } from "@/lib/cache";
import { ytFetch } from "@/lib/youtube-api";
import { mitCourses, devtoArticles } from "./resources";

const HOUR = 3600;
const DAY = 24 * HOUR;
const DEFAULT_QUERY = "programming tutorial course";
const FILTER_MODEL = process.env.GROQ_FILTER_MODEL || "openai/gpt-oss-20b"; // fast small model for yes/no + id filtering

// ─── helpers ────────────────────────────────────────────────────────────────

export function normalizeQuery(q) {
  return (q || "").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 100);
}

export function formatDuration(iso) {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || "");
  if (!m) return null;
  const [h, min, s] = [+(m[1] || 0), +(m[2] || 0), +(m[3] || 0)];
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(min)}:${pad(s)}` : `${min}:${pad(s)}`;
}

function slimSnippet(sn = {}) {
  return {
    title: sn.title,
    channelId: sn.channelId,
    channelTitle: sn.channelTitle,
    publishedAt: sn.publishedAt,
    thumbnails: {
      medium: sn.thumbnails?.medium ? { url: sn.thumbnails.medium.url } : undefined,
      high: sn.thumbnails?.high ? { url: sn.thumbnails.high.url } : undefined,
    },
  };
}

/** Fetch durations/views for up to 50 ids in one 1-unit call. */
async function getDetailsMap(ids) {
  if (!ids.length) return {};
  try {
    const data = await ytFetch("videos", { part: "contentDetails,statistics", id: ids.join(","), maxResults: 50 }, 1);
    return Object.fromEntries(
      (data.items || []).map((v) => [
        v.id,
        { duration: formatDuration(v.contentDetails?.duration), viewCount: v.statistics?.viewCount },
      ])
    );
  } catch (e) {
    console.error("[youtube] details lookup failed:", e.message);
    return {};
  }
}

// Fast path: obviously-educational queries skip the LLM entirely.
const EDU_HINT =
  /\b(tutorial|course|learn|lecture|lesson|explained|guide|how to|introduction|intro to|crash course|bootcamp|dsa|algorithm|data structure|programming|coding|developer|javascript|typescript|python|java|c\+\+|golang|rust|react|next\.?js|node|sql|database|machine learning|deep learning|devops|docker|kubernetes|aws|linux|git|math|calculus|algebra|physics|chemistry|biology|economics|history|grammar|english|exam|jee|neet|upsc|gate)\b/i;

/** Returns true / false / null(unknown → fail open). Cached for 30 days per query. */
async function isEducationalQuery(q) {
  if (EDU_HINT.test(q)) return true;
  try {
    return await cached(`edu:v1:${q}`, { fresh: 30 * DAY }, async () => {
      const answer = await askOpenAI(
        `Evaluate this search query: "${q}".
Is this query related to education, programming, technology, tutorials, courses, learning, or self-improvement?
Respond with exactly one word: "YES" or "NO".`,
        { model: FILTER_MODEL, maxTokens: 200, limiter: "groq-filter" }
      );
      const verdict = answer?.trim().toUpperCase();
      if (verdict?.startsWith("NO")) return false;
      if (verdict?.startsWith("YES")) return true;
      throw new Error("classifier unavailable"); // don't cache unknowns
    });
  } catch {
    return null;
  }
}

async function aiFilterItems(items) {
  if (items.length === 0) return items;
  const list = items.map((it) => `ID: ${it.id.videoId} | Title: ${it.snippet.title}`).join("\n");
  const answer = await askOpenAI(
    `You are a strict educational content filter. I will provide a list of videos with their ID and Title.
Your job is to identify ONLY the ones that are high-quality, genuine educational tutorials, courses, computer science lectures, or programming guides.
Reject ANY entertainment, gossip, vlogs, funny shorts, compilation videos, or non-educational content carefully.
Return ONLY a comma-separated list of the perfectly valid educational video IDs. Provide no other text, no markdown format, and no explanation.

Here is the list:
${list}`,
    { model: FILTER_MODEL, maxTokens: 1200, limiter: "groq-filter" }
  );
  if (!answer) return items;
  const valid = new Set(answer.match(/[A-Za-z0-9_-]{11}/g) || []);
  const filtered = items.filter((it) => valid.has(it.id.videoId));
  return filtered.length > 0 ? filtered : items; // safety net
}

/**
 * Real courses (MIT OpenCourseWare / MITx) and articles (Dev.to) for a query,
 * shaped like feed items. Free APIs, cached 24h per query, never throws.
 */
async function searchOtherPlatforms(q) {
  try {
    return await cached(`platforms:v3:${q}`, { fresh: DAY, stale: 6 * DAY }, async () => {
      const [courses, articles] = await Promise.all([
        mitCourses(q, 3).catch(() => []),
        devtoArticles(q, [], 3, { strict: true }).catch(() => []),
      ]);
      const thumbs = (url) => (url ? { medium: { url }, high: { url } } : {});
      return {
        courses: courses.map((c) => ({
          id: { videoId: `mit-${c.id}` },
          platform: "mit",
          kind: "course",
          url: c.url,
          badge: c.free ? "Free course" : "Course",
          snippet: { title: c.title, channelTitle: c.provider, thumbnails: thumbs(c.image) },
        })),
        articles: articles.map((a) => ({
          id: { videoId: `devto-${a.id}` },
          platform: "devto",
          kind: "article",
          url: a.url,
          badge: a.readingTime ? `${a.readingTime} min read` : "Article",
          snippet: { title: a.title, channelTitle: a.author, thumbnails: thumbs(a.image) },
        })),
      };
    });
  } catch {
    return { courses: [], articles: [] };
  }
}

/** Weave courses/articles into the video list at a steady rhythm (every 3rd slot). */
function interleave(videos, { courses, articles }) {
  const extras = [];
  for (let i = 0; i < Math.max(courses.length, articles.length); i++) {
    if (courses[i]) extras.push(courses[i]);
    if (articles[i]) extras.push(articles[i]);
  }
  const out = [];
  let v = 0;
  let e = 0;
  while (v < videos.length || e < extras.length) {
    if (out.length % 3 === 2 && e < extras.length) out.push(extras[e++]);
    else if (v < videos.length) out.push(videos[v++]);
    else out.push(extras[e++]);
  }
  return out;
}

// ─── public API ─────────────────────────────────────────────────────────────

/**
 * Search videos. Shape is kept compatible with the existing feed:
 * { items: [{ id: { videoId }, snippet, platform, duration }], nextPageToken, blockedByAI, rateLimited }
 *
 * studyMode (default on) restricts results to educational content: the query is
 * classified, results are AI-filtered, and courses/articles are mixed in. With it
 * off, search behaves like plain YouTube.
 */
export async function searchVideos(rawQuery, pageToken = "", { studyMode = true } = {}) {
  const query = normalizeQuery(rawQuery);
  if (!studyMode) return searchAllVideos(query, pageToken);
  try {
    if (query && (await isEducationalQuery(query)) === false) {
      return { items: [], nextPageToken: null, blockedByAI: true, rateLimited: false };
    }

    const q = query || DEFAULT_QUERY;
    // Other platforms are fetched alongside YouTube (first page only) so they add no latency.
    const platformsPromise = pageToken ? null : searchOtherPlatforms(q);
    const page = await cached(
      `yt:search:v3:${q}:${pageToken || "-"}`,
      { fresh: query ? DAY : 6 * HOUR, stale: 7 * DAY },
      async () => {
        const data = await ytFetch(
          "search",
          {
            part: "snippet",
            type: "video",
            q: `${q} -shorts -prank -funny -entertainment -comedy -vlog -gossip`,
            maxResults: 20,
            videoCategoryId: "27",
            videoEmbeddable: "true",
            safeSearch: "strict",
            videoDuration: "medium",
            relevanceLanguage: "en",
            ...(pageToken ? { pageToken } : {}),
          },
          100
        );

        let items = (data.items || [])
          .filter((it) => it.id?.videoId)
          .map((it) => ({ id: { videoId: it.id.videoId }, snippet: slimSnippet(it.snippet), platform: "youtube", kind: "video" }));

        const [filtered, details] = await Promise.all([
          aiFilterItems(items).catch(() => items),
          getDetailsMap(items.map((it) => it.id.videoId)),
        ]);
        items = filtered.map((it) => ({ ...it, ...details[it.id.videoId] }));

        return { items, nextPageToken: data.nextPageToken || null };
      }
    );

    return {
      items: pageToken ? page.items : interleave(page.items, await platformsPromise),
      nextPageToken: page.nextPageToken,
      blockedByAI: false,
      rateLimited: false,
    };
  } catch (error) {
    console.error("[youtube] searchVideos failed:", error.message);
    return { items: [], nextPageToken: null, blockedByAI: false, rateLimited: false, error: true };
  }
}

/** Unfiltered YouTube search, used when study mode is off. */
async function searchAllVideos(query, pageToken) {
  try {
    const page = await cached(
      `yt:search:open:v1:${query}:${pageToken || "-"}`,
      { fresh: query ? DAY : 6 * HOUR, stale: 7 * DAY },
      async () => {
        const data = await ytFetch(
          "search",
          {
            part: "snippet",
            type: "video",
            maxResults: 20,
            videoEmbeddable: "true",
            ...(query ? { q: query } : { order: "viewCount" }),
            ...(pageToken ? { pageToken } : {}),
          },
          100
        );
        const items = (data.items || [])
          .filter((it) => it.id?.videoId)
          .map((it) => ({ id: { videoId: it.id.videoId }, snippet: slimSnippet(it.snippet), platform: "youtube", kind: "video" }));
        const details = await getDetailsMap(items.map((it) => it.id.videoId));
        return {
          items: items.map((it) => ({ ...it, ...details[it.id.videoId] })),
          nextPageToken: data.nextPageToken || null,
        };
      }
    );
    return { items: page.items, nextPageToken: page.nextPageToken, blockedByAI: false, rateLimited: false };
  } catch (error) {
    console.error("[youtube] searchAllVideos failed:", error.message);
    return { items: [], nextPageToken: null, blockedByAI: false, rateLimited: false, error: true };
  }
}

/** Video metadata (1 unit, cached 6h fresh / 30d stale). */
export async function getVideoInfo(videoId) {
  try {
    return await cached(`yt:video:v2:${videoId}`, { fresh: 6 * HOUR, stale: 30 * DAY }, async () => {
      const data = await ytFetch("videos", { part: "snippet,contentDetails,statistics", id: videoId }, 1);
      const v = data.items?.[0];
      if (!v) throw new Error("not found");
      return {
        title: v.snippet.title,
        description: v.snippet.description,
        channelId: v.snippet.channelId,
        channelTitle: v.snippet.channelTitle,
        publishedAt: v.snippet.publishedAt,
        categoryId: v.snippet.categoryId,
        viewCount: v.statistics?.viewCount,
        likeCount: v.statistics?.likeCount,
        duration: v.contentDetails?.duration,
      };
    });
  } catch (error) {
    console.error("[youtube] getVideoInfo failed:", error.message);
    return null;
  }
}

/** Related videos for the sidebar (100 units on miss, cached 7d fresh / 30d stale per video). */
export async function getRelatedVideos(videoId, info, { studyMode = true } = {}) {
  if (!info) return [];
  try {
    return await cached(`yt:related:${studyMode ? "v3" : "open:v1"}:${videoId}`, { fresh: 7 * DAY, stale: 30 * DAY }, async () => {
      // Short, clean topic query gives better matches than the full noisy title.
      const topic = info.title
        .replace(/&\w+;|&#\d+;/g, " ")
        .replace(/[|#\[\](){}:!?"'“”,.-]+/g, " ")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 8)
        .join(" ");

      const data = await ytFetch(
        "search",
        {
          part: "snippet",
          type: "video",
          q: topic,
          maxResults: 12,
          videoEmbeddable: "true",
          ...(studyMode ? { videoCategoryId: "27", safeSearch: "strict" } : {}),
        },
        100
      );

      const items = (data.items || []).filter((it) => it.id?.videoId && it.id.videoId !== videoId);
      const details = await getDetailsMap(items.map((it) => it.id.videoId));
      return items.map((it) => ({
        videoId: it.id.videoId,
        title: it.snippet.title,
        thumbnail: it.snippet.thumbnails?.medium?.url || it.snippet.thumbnails?.high?.url || it.snippet.thumbnails?.default?.url,
        channelId: it.snippet.channelId,
        channelTitle: it.snippet.channelTitle,
        publishedAt: it.snippet.publishedAt,
        duration: details[it.id.videoId]?.duration || null,
        platform: "youtube",
      }));
    });
  } catch (error) {
    console.error("[youtube] getRelatedVideos failed:", error.message);
    return [];
  }
}

/** Autocomplete suggestions from Google's YouTube suggest endpoint — costs 0 quota units. */
export async function getSuggestions(rawQuery) {
  const q = normalizeQuery(rawQuery);
  if (!q) return [];
  try {
    return await cached(`yt:suggest:v1:${q}`, { fresh: DAY, stale: 6 * DAY }, async () => {
      const res = await fetch(
        `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=en&q=${encodeURIComponent(q)}`,
        { cache: "no-store", signal: AbortSignal.timeout(2500) }
      );
      if (!res.ok) throw new Error(`suggest ${res.status}`);
      const charset = /charset=([^;]+)/i.exec(res.headers.get("content-type") || "")?.[1] || "utf-8";
      const text = new TextDecoder(charset).decode(await res.arrayBuffer());
      const [, list] = JSON.parse(text);
      return Array.isArray(list) ? list.slice(0, 8) : [];
    });
  } catch (error) {
    console.error("[youtube] suggestions failed:", error.message);
    return [];
  }
}

// ─── channels & playlists ───────────────────────────────────────────────────
//
// Cost: channels.list / playlists.list / playlistItems.list = 1 unit each, so browsing
// a channel's latest uploads and playlists is nearly free. Only "Popular" sorting and
// searching inside a channel use search.list (100 units), and both are cached for a day.

const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
const PLAYLIST_ID = /^[A-Za-z0-9_-]{10,64}$/;
const PAGE_SIZE = 24;

export const isChannelId = (id) => CHANNEL_ID.test(id || "");
export const isPlaylistId = (id) => PLAYLIST_ID.test(id || "");

const bestThumb = (t = {}) => t.maxres?.url || t.high?.url || t.medium?.url || t.default?.url || null;

/** Shape every channel/playlist video the same way, with duration + views from one extra 1-unit call. */
async function toVideoCards(rows) {
  const details = await getDetailsMap(rows.map((r) => r.videoId));
  return rows.map((r) => ({ ...r, ...details[r.videoId] }));
}

/** Channel profile (1 unit, cached 1d fresh / 30d stale). Returns null for unknown ids. */
export async function getChannel(channelId) {
  if (!isChannelId(channelId)) return null;
  try {
    return await cached(`yt:channel:v1:${channelId}`, { fresh: DAY, stale: 30 * DAY }, async () => {
      const data = await ytFetch(
        "channels",
        { part: "snippet,statistics,brandingSettings,contentDetails", id: channelId },
        1
      );
      const c = data.items?.[0];
      if (!c) throw new Error("not found");
      const banner = c.brandingSettings?.image?.bannerExternalUrl;
      return {
        id: c.id,
        title: c.snippet.title,
        handle: c.snippet.customUrl || null,
        description: c.snippet.description || "",
        avatar: bestThumb(c.snippet.thumbnails),
        // "=w2120-…" asks YouTube's image server for the wide, cropped desktop banner
        banner: banner ? `${banner}=w2120-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj` : null,
        country: c.snippet.country || null,
        publishedAt: c.snippet.publishedAt,
        subscriberCount: c.statistics?.hiddenSubscriberCount ? null : c.statistics?.subscriberCount ?? null,
        videoCount: c.statistics?.videoCount ?? null,
        viewCount: c.statistics?.viewCount ?? null,
        uploadsPlaylistId: c.contentDetails?.relatedPlaylists?.uploads || null,
      };
    });
  } catch (error) {
    if (error.message !== "not found") console.error("[youtube] getChannel failed:", error.message);
    return null;
  }
}

/** One page of a playlist's videos, skipping private/deleted entries. Cached 6h fresh / 7d stale. */
export async function getPlaylistVideos(playlistId, pageToken = "") {
  if (!isPlaylistId(playlistId)) return { items: [], nextPageToken: null };
  return cached(`yt:plitems:v1:${playlistId}:${pageToken || "-"}`, { fresh: 6 * HOUR, stale: 7 * DAY }, async () => {
    const data = await ytFetch(
      "playlistItems",
      { part: "snippet,contentDetails", playlistId, maxResults: PAGE_SIZE, ...(pageToken ? { pageToken } : {}) },
      1
    );
    const rows = (data.items || [])
      .filter((it) => it.contentDetails?.videoId && bestThumb(it.snippet?.thumbnails))
      .map((it) => ({
        videoId: it.contentDetails.videoId,
        title: it.snippet.title,
        thumbnail: it.snippet.thumbnails?.medium?.url || bestThumb(it.snippet.thumbnails),
        channelId: it.snippet.videoOwnerChannelId || it.snippet.channelId,
        channelTitle: it.snippet.videoOwnerChannelTitle || it.snippet.channelTitle,
        publishedAt: it.contentDetails.videoPublishedAt || it.snippet.publishedAt,
      }));
    return {
      items: await toVideoCards(rows),
      nextPageToken: data.nextPageToken || null,
      total: data.pageInfo?.totalResults ?? null,
    };
  });
}

/** search.list scoped to one channel — used for "Popular" and in-channel search (100 units, cached 1d). */
async function searchInChannel(channelId, { q = "", order = "relevance", pageToken = "" }) {
  const query = normalizeQuery(q);
  return cached(
    `yt:chsearch:v1:${channelId}:${order}:${query}:${pageToken || "-"}`,
    { fresh: DAY, stale: 7 * DAY },
    async () => {
      const data = await ytFetch(
        "search",
        {
          part: "snippet",
          type: "video",
          channelId,
          order,
          maxResults: PAGE_SIZE,
          ...(query ? { q: query } : {}),
          ...(pageToken ? { pageToken } : {}),
        },
        100
      );
      const rows = (data.items || [])
        .filter((it) => it.id?.videoId)
        .map((it) => ({
          videoId: it.id.videoId,
          title: it.snippet.title,
          thumbnail: it.snippet.thumbnails?.medium?.url || bestThumb(it.snippet.thumbnails),
          channelId: it.snippet.channelId,
          channelTitle: it.snippet.channelTitle,
          publishedAt: it.snippet.publishedAt,
        }));
      return { items: await toVideoCards(rows), nextPageToken: data.nextPageToken || null };
    }
  );
}

/**
 * A channel's videos.
 * @param {"latest"|"popular"} sort latest walks the uploads playlist (1 unit/page); popular uses search (100)
 * @param {string} q optional search inside the channel
 */
export async function getChannelVideos(channelId, { sort = "latest", q = "", pageToken = "" } = {}) {
  if (!isChannelId(channelId)) return { items: [], nextPageToken: null, error: true };
  try {
    if (q.trim()) return await searchInChannel(channelId, { q, order: "relevance", pageToken });
    if (sort === "popular") return await searchInChannel(channelId, { order: "viewCount", pageToken });
    const channel = await getChannel(channelId);
    if (!channel?.uploadsPlaylistId) return { items: [], nextPageToken: null };
    return await getPlaylistVideos(channel.uploadsPlaylistId, pageToken);
  } catch (error) {
    console.error("[youtube] getChannelVideos failed:", error.message);
    return { items: [], nextPageToken: null, error: true };
  }
}

/** A channel's public playlists (1 unit/page, cached 1d fresh / 7d stale). */
export async function getChannelPlaylists(channelId, pageToken = "") {
  if (!isChannelId(channelId)) return { items: [], nextPageToken: null, error: true };
  try {
    return await cached(`yt:chplaylists:v1:${channelId}:${pageToken || "-"}`, { fresh: DAY, stale: 7 * DAY }, async () => {
      const data = await ytFetch(
        "playlists",
        { part: "snippet,contentDetails", channelId, maxResults: PAGE_SIZE, ...(pageToken ? { pageToken } : {}) },
        1
      );
      return {
        items: (data.items || [])
          .filter((p) => p.contentDetails?.itemCount > 0)
          .map((p) => ({
            id: p.id,
            title: p.snippet.title,
            thumbnail: p.snippet.thumbnails?.medium?.url || bestThumb(p.snippet.thumbnails),
            count: p.contentDetails.itemCount,
            publishedAt: p.snippet.publishedAt,
          })),
        nextPageToken: data.nextPageToken || null,
      };
    });
  } catch (error) {
    console.error("[youtube] getChannelPlaylists failed:", error.message);
    return { items: [], nextPageToken: null, error: true };
  }
}

/** Playlist metadata (1 unit, cached 1d fresh / 30d stale). Returns null for unknown ids. */
export async function getPlaylist(playlistId) {
  if (!isPlaylistId(playlistId)) return null;
  try {
    return await cached(`yt:playlist:v1:${playlistId}`, { fresh: DAY, stale: 30 * DAY }, async () => {
      const data = await ytFetch("playlists", { part: "snippet,contentDetails", id: playlistId }, 1);
      const p = data.items?.[0];
      if (!p) throw new Error("not found");
      return {
        id: p.id,
        title: p.snippet.title,
        description: p.snippet.description || "",
        thumbnail: bestThumb(p.snippet.thumbnails),
        channelId: p.snippet.channelId,
        channelTitle: p.snippet.channelTitle,
        count: p.contentDetails?.itemCount ?? null,
        publishedAt: p.snippet.publishedAt,
      };
    });
  } catch (error) {
    if (error.message !== "not found") console.error("[youtube] getPlaylist failed:", error.message);
    return null;
  }
}
