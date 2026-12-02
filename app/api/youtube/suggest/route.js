import { getSuggestions } from "@/app/utils/youtube";
import { cachedJson } from "@/lib/http-cache";

export async function GET(req) {
  const q = new URL(req.url).searchParams.get("q") || "";
  const suggestions = await getSuggestions(q);
  return cachedJson({ suggestions }, { sMaxAge: 86400, swr: 604800, maxAge: 3600 });
}
