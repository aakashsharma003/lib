import { getVideoInfo } from "@/app/utils/youtube";
import { getResources } from "@/app/utils/resources";
import { resolveSecureId } from "@/lib/secure-video";
import { cachedJson, noStoreJson } from "@/lib/http-cache";

/** GET /api/resources?sid=<encryptedId> → blogs, docs, Q&A, courses and books for the video's topic */
export async function GET(req) {
  const sid = new URL(req.url).searchParams.get("sid");
  const videoId = await resolveSecureId(sid);
  if (!videoId) return noStoreJson({ error: "invalid" }, 404);

  const info = await getVideoInfo(videoId);
  if (!info) return noStoreJson({ error: "unavailable" }, 502);

  try {
    const resources = await getResources(videoId, info);
    return cachedJson(resources, { sMaxAge: 86400, swr: 604800, maxAge: 3600 });
  } catch (e) {
    console.error("[resources] failed:", e.message);
    return noStoreJson({ error: "unavailable" }, 502);
  }
}
