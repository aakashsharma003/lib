import { getRelatedVideos, getVideoInfo } from "@/app/utils/youtube";
import { resolveSecureId } from "@/lib/secure-video";
import { cachedJson, noStoreJson } from "@/lib/http-cache";

/** GET /api/youtube/related?sid=<encryptedId>&study=0|1 → { videos } */
export async function GET(req) {
  const params = new URL(req.url).searchParams;
  const sid = params.get("sid");
  const studyMode = params.get("study") !== "0";
  const videoId = await resolveSecureId(sid);
  if (!videoId) return noStoreJson({ videos: [] }, 404);

  const info = await getVideoInfo(videoId); // served from cache in practice
  // Don't spend 100 units on related results for a video we're going to block anyway.
  if (!info || (studyMode && String(info.categoryId) !== "27")) return noStoreJson({ videos: [] });

  const videos = await getRelatedVideos(videoId, info, { studyMode });
  if (!videos.length) return noStoreJson({ videos });
  return cachedJson({ videos }, { sMaxAge: 86400, swr: 604800, maxAge: 3600 });
}
