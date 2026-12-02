import { getChannelPlaylists, getChannelVideos, isChannelId } from "@/app/utils/youtube";
import { cachedJson, noStoreJson } from "@/lib/http-cache";

/**
 * GET /api/youtube/channel?id=<channelId>&tab=videos|playlists&sort=latest|popular&q=&pageToken=
 * → { items, nextPageToken }
 */
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const id = p.get("id") || "";
  if (!isChannelId(id)) return noStoreJson({ items: [], error: "invalid" }, 404);

  const pageToken = p.get("pageToken") || "";
  const result =
    p.get("tab") === "playlists"
      ? await getChannelPlaylists(id, pageToken)
      : await getChannelVideos(id, {
          sort: p.get("sort") === "popular" ? "popular" : "latest",
          q: (p.get("q") || "").slice(0, 100),
          pageToken,
        });

  if (result.error) return noStoreJson(result, 502);
  return cachedJson(result, { sMaxAge: 3600, swr: 86400, maxAge: 300 });
}
