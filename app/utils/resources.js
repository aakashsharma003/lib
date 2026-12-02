/**
 * Educational resources beyond YouTube — SERVER ONLY.
 *
 * All sources are free, keyless public APIs / RSS feeds:
 *   Wikipedia (concepts) · MDN (web docs) · Stack Overflow (Q&A) · Open Library (books)
 *   MIT Learn (MIT OpenCourseWare + MITx/edX courses)
 *   Blogs: Dev.to · Medium · freeCodeCamp News · Hacker News (community discussions)
 * Every fetcher has a short timeout and returns [] on failure, so one slow or
 * broken source never blocks the page. Results are cached via lib/cache.
 */
import { cached } from "@/lib/cache";
import { askOpenAI } from "./openAI";

const DAY = 86400;
const UA = { "User-Agent": "LibraryLearningApp/1.0 (educational resource lookup)" };
const FILTER_MODEL = process.env.GROQ_FILTER_MODEL || "openai/gpt-oss-20b";

const STOPWORDS = new Set(
  "a an the and or of in on for to with by from at as is are was be how what why when which who do does did your you i me my we our this that these those it its into about vs versus full complete course tutorial tutorials guide beginners beginner beginner's part lecture lesson explained explain introduction intro learn learning video videos minutes minute hour hours in easy simple best new 2023 2024 2025 2026 hindi english step by basics fundamentals overview concepts path".split(
    " "
  )
);

export function keywords(text) {
  return [
    ...new Set(
      (text || "")
        .toLowerCase()
        .replace(/&\w+;|&#\d+;/g, " ")
        .replace(/[^a-z0-9+#.\s-]/g, " ")
        .split(/\s+/)
        .map((w) => w.replace(/^[.-]+|[.-]+$/g, ""))
        .filter((w) => w.length > 1 && !STOPWORDS.has(w))
    ),
  ];
}

function overlap(words, text) {
  const t = (text || "").toLowerCase();
  return words.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0);
}

const decode = (s = "") =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

async function getJson(url) {
  const res = await fetch(url, { headers: UA, cache: "no-store", signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
}

async function getText(url) {
  const res = await fetch(url, { headers: UA, cache: "no-store", signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.text();
}

const stripTags = (html = "") => decode(html.replace(/<[^>]+>/g, " ").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))).replace(/\s+/g, " ").trim();
const cdata = (s = "") => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
const slugify = (s = "") => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Minimal RSS 2.0 parser — enough for Medium and freeCodeCamp (Ghost) feeds. */
function parseRss(xml) {
  return xml
    .split(/<item>/)
    .slice(1)
    .map((chunk) => {
      const tag = (name) => cdata(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(chunk)?.[1] || "");
      const description = tag("description");
      return {
        title: stripTags(tag("title")),
        link: tag("link"),
        author: stripTags(tag("dc:creator")),
        publishedAt: tag("pubDate") ? new Date(tag("pubDate")).toISOString() : null,
        categories: [...chunk.matchAll(/<category>([\s\S]*?)<\/category>/g)].map((m) => stripTags(cdata(m[1])).toLowerCase()),
        description,
        image: /<media:content[^>]+url="([^"]+)"/.exec(chunk)?.[1] || /<img[^>]+src="([^"]+)"/.exec(description)?.[1] || null,
      };
    })
    .filter((it) => it.title && it.link);
}

/**
 * Collect on-topic posts from tag feeds, most specific tag first, until `limit` is reached.
 * Tag feeds list *latest* posts, so each post must itself mention the topic (not just share
 * a broad tag like "react") and is ranked by how well it matches.
 */
async function fromTagFeeds(slugs, words, limit, buildUrl, toArticle) {
  const need = Math.min(words.length, 2);
  const out = [];
  const seen = new Set();
  for (const slug of slugs.slice(0, 4)) {
    const xml = await getText(buildUrl(slug)).catch(() => "");
    const ranked = parseRss(xml)
      .filter((it) => !seen.has(it.link))
      .map((it) => ({ it, hits: overlap(words, `${it.title} ${it.categories.join(" ")} ${stripTags(it.description).slice(0, 400)}`) }))
      .filter(({ hits }) => hits >= need)
      .sort((a, b) => b.hits - a.hits || (b.it.publishedAt || "").localeCompare(a.it.publishedAt || ""));
    for (const { it } of ranked) {
      seen.add(it.link);
      out.push(toArticle(it));
    }
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

async function mediumArticles(topic, slugs, limit = 5) {
  return fromTagFeeds(slugs, keywords(topic), limit, (slug) => `https://medium.com/feed/tag/${slug}`, (it) => ({
    id: `medium-${/[0-9a-f]{8,}$/.exec(it.link.split("?")[0])?.[0] || it.link}`,
    source: "medium",
    title: it.title,
    url: it.link.split("?")[0],
    image: it.image,
    author: it.author || "Medium",
    summary: stripTags(/medium-feed-snippet">([\s\S]*?)<\/p>/.exec(it.description)?.[1] || ""),
    publishedAt: it.publishedAt,
  }));
}

async function freeCodeCampArticles(topic, slugs, limit = 5) {
  return fromTagFeeds(slugs, keywords(topic), limit, (slug) => `https://www.freecodecamp.org/news/tag/${slug}/rss/`, (it) => ({
    id: `fcc-${it.link}`,
    source: "freecodecamp",
    title: it.title,
    url: it.link,
    image: it.image,
    author: it.author || "freeCodeCamp",
    summary: stripTags(it.description).slice(0, 220),
    publishedAt: it.publishedAt,
  }));
}

/** Hacker News stories about the topic (Algolia search, ranked by relevance, ≥20 points). */
async function hackerNews(topic, limit = 5) {
  const words = keywords(topic);
  const search = (q) =>
    getJson(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&numericFilters=points%3E20&hitsPerPage=15`);
  // Algolia requires every word to match, so long topics often return nothing: retry with the core words.
  let hits = (await search(topic)).hits || [];
  if (hits.length < 3 && words.length > 2) hits = (await search(words.slice(0, 2).join(" "))).hits || [];
  return hits
    .filter((h) => h.url && h.title && overlap(words, h.title) >= Math.min(words.length, 2))
    .slice(0, limit)
    .map((h) => ({
      id: h.objectID,
      title: h.title,
      url: h.url,
      discussionUrl: `https://news.ycombinator.com/item?id=${h.objectID}`,
      domain: (() => {
        try {
          return new URL(h.url).hostname.replace(/^www\./, "");
        } catch {
          return null;
        }
      })(),
      points: h.points || 0,
      comments: h.num_comments || 0,
      publishedAt: h.created_at || null,
    }));
}

/** Round-robin merge so no single blog platform dominates the list. */
function mixSources(...lists) {
  const out = [];
  const seen = new Set();
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) {
    for (const list of lists) {
      const a = list[i];
      if (a && !seen.has(a.url)) {
        seen.add(a.url);
        out.push(a);
      }
    }
  }
  return out;
}

async function safe(promise, label) {
  try {
    return await promise;
  } catch (e) {
    console.warn(`[resources] ${label} failed:`, e.message);
    return [];
  }
}

// ─── individual sources ─────────────────────────────────────────────────────

export async function mitCourses(query, limit = 4) {
  const words = keywords(query);
  if (!words.length) return [];
  const data = await getJson(
    `https://api.learn.mit.edu/api/v1/learning_resources_search/?q=${encodeURIComponent(query)}&resource_type=course&limit=12`
  );
  // MIT search is fuzzy; keep only courses that actually mention the topic.
  const need = Math.max(1, Math.ceil(words.length / 2));
  return (data.results || [])
    .map((r) => ({ r, score: overlap(words, `${r.title} ${r.description || ""}`) }))
    .filter(({ score }) => score >= need)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ r }) => ({
      id: String(r.id),
      title: r.title,
      url: r.url,
      image: r.image?.url || null,
      provider: r.offered_by?.name || r.platform?.name || "MIT",
      free: !!r.free,
      certificate: !!r.certification,
    }));
}

/** Dev.to only supports tag lookup, so pick tags from the topic and rank by relevance. */
export async function devtoArticles(query, tags = [], limit = 5, { strict = false } = {}) {
  const words = keywords(query);
  const candidates = [
    ...tags,
    words.length > 1 && words.length <= 3 ? words.join("").replace(/[^a-z0-9]/g, "") : null,
    ...words.map((w) => w.replace(/[^a-z0-9]/g, "")),
  ].filter((t, i, arr) => t && t.length > 1 && arr.indexOf(t) === i);

  for (const tag of candidates.slice(0, 3)) {
    const list = await getJson(`https://dev.to/api/articles?tag=${encodeURIComponent(tag)}&per_page=30&top=365`).catch(() => []);
    if (!Array.isArray(list) || list.length === 0) continue;
    return list
      .map((a) => ({
        a,
        textHits: overlap(words, `${a.title} ${a.description || ""}`),
        score: overlap(words, `${a.title} ${(a.tag_list || []).join(" ")} ${a.description || ""}`) * 1000 + (a.positive_reactions_count || 0),
      }))
      // strict: the article itself must talk about the topic, not just share a broad tag
      .filter(({ textHits }) => !strict || textHits >= Math.min(words.length, 2))
      .sort((x, y) => y.score - x.score)
      .slice(0, limit)
      .map(({ a }) => ({
        id: String(a.id),
        source: "devto",
        title: a.title,
        url: a.url,
        image: a.cover_image || a.social_image || null,
        summary: a.description || "",
        publishedAt: a.published_at || null,
        author: a.user?.name || "DEV Community",
        readingTime: a.reading_time_minutes || null,
        reactions: a.positive_reactions_count || 0,
      }));
  }
  return [];
}

async function wikipedia(topic, title) {
  let page = title;
  if (!page) {
    const s = await getJson(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&srlimit=1&format=json&origin=*`
    );
    page = s?.query?.search?.[0]?.title;
  }
  if (!page) return [];
  const d = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(page.replace(/ /g, "_"))}`);
  if (!d?.extract || d.type === "disambiguation") return [];
  return [
    {
      title: d.title,
      summary: d.extract,
      url: d.content_urls?.desktop?.page,
      image: d.thumbnail?.source || null,
    },
  ];
}

async function mdnDocs(topic, limit = 4) {
  const d = await getJson(`https://developer.mozilla.org/api/v1/search?q=${encodeURIComponent(topic)}&size=${limit}&locale=en-US`);
  return (d.documents || []).map((x) => ({
    title: x.title,
    summary: x.summary,
    url: `https://developer.mozilla.org${x.mdn_url}`,
  }));
}

async function stackOverflow(topic, limit = 5) {
  const d = await getJson(
    `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(topic)}&accepted=True&site=stackoverflow&pagesize=${limit}`
  );
  return (d.items || []).map((x) => ({
    title: decode(x.title),
    url: x.link,
    score: x.score,
    answers: x.answer_count,
    tags: (x.tags || []).slice(0, 3),
  }));
}

async function books(topic, limit = 4) {
  const d = await getJson(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(topic)}&limit=${limit}&fields=title,key,cover_i,author_name,first_publish_year`
  );
  return (d.docs || []).map((b) => ({
    title: b.title,
    url: `https://openlibrary.org${b.key}`,
    image: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg` : null,
    author: b.author_name?.[0] || null,
    year: b.first_publish_year || null,
  }));
}

// ─── topic extraction ───────────────────────────────────────────────────────

/** Turn a noisy video title into a clean, searchable topic. Cached per video for 30 days. */
async function getTopic(videoId, info) {
  const fallback = () => {
    const words = keywords(info.title).slice(0, 5);
    return { topic: words.join(" ") || info.title, wikipedia: null, tags: [], slugs: [], software: true, web: false };
  };
  try {
    return await cached(`topic:v2:${videoId}`, { fresh: 30 * DAY }, async () => {
      const answer = await askOpenAI(
        `Extract the core learning topic of this educational video.
Title: ${info.title}
Channel: ${info.channelTitle}
Description: ${(info.description || "").slice(0, 600)}

Respond with ONLY minified JSON, no markdown:
{"topic":"2-5 word subject to search docs/courses for","wikipedia":"exact English Wikipedia article title for the main concept, or null","tags":["up to 3 lowercase alphanumeric dev.to tags, e.g. react, python, machinelearning"],"slugs":["up to 3 hyphenated blog tag slugs, most specific first, e.g. react-hooks, machine-learning, javascript"],"software":true if about programming/software,"web":true if about web development}`,
        { model: FILTER_MODEL, maxTokens: 600, limiter: "groq-filter" }
      );
      const json = JSON.parse(answer?.match(/\{[\s\S]*\}/)?.[0] || "null");
      if (!json?.topic) throw new Error("no topic");
      return {
        topic: String(json.topic).slice(0, 80),
        wikipedia: json.wikipedia ? String(json.wikipedia).slice(0, 120) : null,
        tags: (Array.isArray(json.tags) ? json.tags : [])
          .map((t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, ""))
          .filter(Boolean)
          .slice(0, 3),
        slugs: (Array.isArray(json.slugs) ? json.slugs : []).map((t) => slugify(String(t))).filter(Boolean).slice(0, 3),
        software: !!json.software,
        web: !!json.web,
      };
    });
  } catch {
    return fallback();
  }
}

/** Tag slugs to try on Medium / freeCodeCamp, most specific first. */
function blogSlugs(t) {
  const words = keywords(t.topic);
  return [
    ...(t.slugs || []),
    words.length > 1 ? slugify(words.slice(0, 3).join(" ")) : null,
    ...(t.tags || []),
    ...words.map(slugify),
  ].filter((x, i, arr) => x && x.length > 1 && arr.indexOf(x) === i);
}

/** Everything related to a video's topic, fetched in parallel. Cached 7d fresh / 30d stale. */
export async function getResources(videoId, info) {
  return cached(`resources:v4:${videoId}`, { fresh: 7 * DAY, stale: 30 * DAY }, async () => {
    const t = await getTopic(videoId, info);
    const slugs = blogSlugs(t);
    const [wiki, docs, devto, medium, fcc, hn, qa, courses, bookList] = await Promise.all([
      safe(wikipedia(t.topic, t.wikipedia), "wikipedia"),
      t.web ? safe(mdnDocs(t.topic), "mdn") : [],
      safe(devtoArticles(t.topic, t.tags, 5, { strict: true }), "devto"),
      safe(mediumArticles(t.topic, slugs), "medium"),
      t.software ? safe(freeCodeCampArticles(t.topic, slugs), "freecodecamp") : [],
      t.software ? safe(hackerNews(t.topic), "hackernews") : [],
      t.software ? safe(stackOverflow(t.topic), "stackoverflow") : [],
      safe(mitCourses(t.topic), "mit"),
      safe(books(t.topic), "openlibrary"),
    ]);
    return {
      topic: t.topic,
      wiki: wiki[0] || null,
      docs,
      articles: mixSources(devto, medium, fcc).slice(0, 12),
      discussions: hn,
      qa,
      courses,
      books: bookList,
    };
  });
}
