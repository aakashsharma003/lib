import { getChannel, getVideoInfo } from "@/app/utils/youtube";
import { resolveSecureId } from "@/lib/secure-video";
import { cachedJson, noStoreJson } from "@/lib/http-cache";

/** GET /api/youtube/video?sid=<encryptedId> → { videoId, info, restricted } */
export async function GET(req) {
  const sid = new URL(req.url).searchParams.get("sid");
  const videoId = await resolveSecureId(sid);
  if (!videoId) return noStoreJson({ invalid: true }, 404);

  const info = await getVideoInfo(videoId);
  if (!info) return noStoreJson({ videoId, info: null, error: true }, 502);

  const restricted = String(info.categoryId) !== "27";
  // Channel avatar + real subscriber count for the video header (1 unit, cached per channel).
  const channel = await getChannel(info.channelId);
  const full = channel
    ? { ...info, channelAvatar: channel.avatar, channelHandle: channel.handle, subscriberCount: channel.subscriberCount }
    : info;
  return cachedJson({ videoId, info: full, restricted }, { sMaxAge: 3600, swr: 86400, maxAge: 300 });
}
