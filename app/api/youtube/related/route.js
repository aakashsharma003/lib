import { getRelatedVideos, getVideoInfo } from "@/app/utils/youtube";
import { resolveSecureId } from "@/lib/secure-video";
import { cachedJson, noStoreJson } from "@/lib/http-cache";

/** GET /api/youtube/related?sid=<encryptedId> → { videos } */
export async function GET(req) {
  const sid = new URL(req.url).searchParams.get("sid");
  const videoId = await resolveSecureId(sid);
  if (!videoId) return noStoreJson({ videos: [] }, 404);

  const info = await getVideoInfo(videoId); // served from cache in practice
  // Don't spend 100 units on related results for a video we're going to block anyway.
  if (!info || String(info.categoryId) !== "27") return noStoreJson({ videos: [] });

  const videos = await getRelatedVideos(videoId, info);
  if (!videos.length) return noStoreJson({ videos });
  return cachedJson({ videos }, { sMaxAge: 86400, swr: 604800, maxAge: 3600 });
}
