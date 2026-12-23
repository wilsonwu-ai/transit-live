// Optional read-only edge cache. Public deployments without VITE_RELAY
// get their agency snapshots from the Pages build instead.
import feeds from "../src/feeds.json" with { type: "json" };
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const name = url.pathname.replace(/^\/feed\//, "");
    if (
      request.method !== "GET" ||
      !url.pathname.startsWith("/feed/") ||
      !Object.hasOwn(feeds, name)
    )
      return new Response("Not found", { status: 404 });
    const cache = caches.default,
      key = new Request(url.origin + url.pathname);
    const hit = await cache.match(key);
    if (hit) return hit;
    const source = await fetch(feeds[name], {
      signal: AbortSignal.timeout(12000),
    });
    if (!source.ok) return new Response("Feed unavailable", { status: 502 });
    const bytes = await source.arrayBuffer();
    const res = new Response(bytes, {
      headers: {
        "Access-Control-Allow-Origin": "https://wilsonwu-ai.github.io",
        "Cache-Control":
          "public, max-age=" +
          (bytes.byteLength < 20 ? 1 : name.endsWith("alerts") ? 60 : 18),
        "Content-Type":
          name === "path" ? "application/json" : "application/x-protobuf",
      },
    });
    ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  },
};
