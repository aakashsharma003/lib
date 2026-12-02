import { searchVideos } from "@/app/utils/youtube";
import { cachedJson, noStoreJson } from "@/lib/http-cache";

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || "";
  const pageToken = searchParams.get("pageToken") || "";

  const studyMode = searchParams.get("study") !== "0";

  const result = await searchVideos(q, pageToken, { studyMode });
  // Never let the CDN pin an error/empty response.
  if (result.error || result.rateLimited) return noStoreJson(result);
  return cachedJson(result, { sMaxAge: 3600, swr: 86400, maxAge: 300 });
}
