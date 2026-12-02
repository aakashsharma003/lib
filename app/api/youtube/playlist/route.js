import { getPlaylistVideos, isPlaylistId } from "@/app/utils/youtube";
import { cachedJson, noStoreJson } from "@/lib/http-cache";

/** GET /api/youtube/playlist?id=<playlistId>&pageToken= → { items, nextPageToken, total } */
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const id = p.get("id") || "";
  if (!isPlaylistId(id)) return noStoreJson({ items: [], error: "invalid" }, 404);
  try {
    const result = await getPlaylistVideos(id, p.get("pageToken") || "");
    return cachedJson(result, { sMaxAge: 3600, swr: 86400, maxAge: 300 });
  } catch (e) {
    console.error("[youtube] playlist route failed:", e.message);
    return noStoreJson({ items: [], nextPageToken: null, error: true }, 502);
  }
}
