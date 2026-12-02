/** JSON response with CDN caching (Vercel edge) + browser caching. */
export function cachedJson(data, { sMaxAge = 3600, swr = 86400, maxAge = 60, status = 200 } = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": `public, max-age=${maxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`,
    },
  });
}

export function noStoreJson(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
