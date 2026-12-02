import { verifySecureVideoLink } from "@/app/actions/video";
import { cached } from "@/lib/cache";

/** Resolve an encrypted video id to the real YouTube id. Valid mappings are cached (they never change). */
export async function resolveSecureId(sid) {
  if (!sid || !/^[A-Za-z0-9_-]{6,64}$/.test(sid)) return null;
  try {
    return await cached(`sid:v1:${sid}`, { fresh: 90 * 86400 }, async () => {
      const id = await verifySecureVideoLink(sid);
      if (!id) throw new Error("invalid");
      return id;
    });
  } catch {
    return null;
  }
}
