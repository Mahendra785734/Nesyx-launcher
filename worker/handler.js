/* The launcher's server code, shared by both Cloudflare setups:
   - Cloudflare Pages: functions/[[path]].js calls it, and _routes.json (from scripts/cf-build.mjs) limits it to the paths below.
   - Cloudflare Workers (wrangler.jsonc): worker/index.js calls it for any request that isn't a file in dist/.
   It handles:
   - /api/tes: one page of the TopEaglerServers rankings, with a CORS header (was api/tes.js on Vercel)
   - /__/auth/*, /__/firebase/*: Google sign-in through this site's own address (was a vercel.json rewrite)
   - /clients/bedrock/__cronus/*, /clients/bedrock/cronus-music.zip: Bedrock's network server (was a vercel.json rewrite)
   - game files over Cloudflare's 25 MiB limit: streamed from this repo's GitHub Pages copy, so the game still loads
     from this site's own address (same saves, same profile sync). Everything else is plain static files. */
const GH_PAGES = "https://eaglercraftlaunchers.github.io/featherlauncher";
/* backup if GitHub Pages is down or hasn't published a file yet; it sends everything as plain text, so the type is set below */
const GH_RAW = "https://raw.githubusercontent.com/eaglercraftlaunchers/featherlauncher/main";
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", wasm: "application/wasm", json: "application/json" };
const FIREBASE = "https://featherlauncher-30f99.firebaseapp.com";
const BEDROCK = "https://feather.jonstearns00-3.workers.dev";

export async function handle(request) {
  const url = new URL(request.url), path = url.pathname;
  if (path === "/api/tes") return tes(url);
  if (path.startsWith("/__/auth/") || path.startsWith("/__/firebase/")) return pass(request, FIREBASE + path + url.search);
  if (path.startsWith("/clients/bedrock/__cronus/")) return pass(request, BEDROCK + path.slice("/clients/bedrock".length) + url.search);
  if (path === "/clients/bedrock/cronus-music.zip") return pass(request, BEDROCK + "/cronus-music.zip");
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
  return bigFile(request, path);
}

/* forward the request as it is (method, body, headers, WebSocket upgrades) to another server */
function pass(request, target) {
  return fetch(new Request(target, request), { redirect: "manual" });
}

async function bigFile(request, path) {
  if (path.endsWith("/")) path += "index.html";
  const headers = new Headers();
  for (const h of ["range", "if-none-match", "if-modified-since", "accept-encoding"]) {
    const v = request.headers.get(h); if (v) headers.set(h, v);
  }
  const opts = { method: request.method, headers, cf: { cacheEverything: true, cacheTtl: 3600 } };
  let r = await fetch(GH_PAGES + path, opts).catch(() => null), raw = false;
  if (!r || r.status >= 500 || r.status === 404) { r = await fetch(GH_RAW + path, opts); raw = true; }
  const out = new Headers(r.headers);
  if (raw) {
    const ext = path.split(".").pop().toLowerCase();
    out.set("Content-Type", TYPES[ext] || "application/octet-stream");
    for (const h of ["content-security-policy", "x-frame-options", "x-content-type-options", "x-xss-protection"]) out.delete(h);
  }
  /* GitHub Pages sends its own caching and cookie rules; keep it short so updated games show up within the hour */
  out.set("Cache-Control", "public, max-age=600");
  for (const h of ["set-cookie", "x-github-request-id", "x-proxy-cache", "via", "x-served-by", "x-cache", "x-cache-hits", "x-timer", "x-fastly-request-id", "strict-transport-security", "source-age", "access-control-allow-origin"]) out.delete(h);
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: out });
}

async function tes(url) {
  const page = Math.floor(Number(url.searchParams.get("page") || 1));
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (!Number.isFinite(page) || page < 1 || page > 500) return new Response("bad page", { status: 400, headers: cors });
  try {
    const r = await fetch(page > 1 ? `https://topeaglerservers.com/page/${page}` : "https://topeaglerservers.com/", {
      headers: { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
                 "Accept": "text/html,application/xhtml+xml", "Accept-Language": "en-US,en;q=0.9" },
      cf: { cacheEverything: true, cacheTtl: 300 }
    });
    return new Response(await r.text(), { status: r.ok ? 200 : 502, headers: { ...cors,
      "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300, stale-while-revalidate=600" } });
  } catch (e) {
    return new Response("couldn't reach topeaglerservers.com", { status: 502, headers: cors });
  }
}
