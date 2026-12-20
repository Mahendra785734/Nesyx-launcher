/* Nesyx Launcher app (service worker). Registered by js/launcher.js; with manifest.webmanifest it makes the
   launcher installable ("Install app" in the top bar), so it opens in its own window.
   - Launcher pages, styles and scripts: from the network when online (so updates show straight away),
     from the saved copy when offline.
   - Games (clients/...): saved the first time they're played, then started from the saved copy,
     so a version you've played works without the internet. A quick check (ETag) fetches a new copy when a game is updated.
   - Clients on the second site are asked for as clients/_extras/<path> (see js/gameload.js) so they're saved too,
     and the older versions on the third and fourth sites as clients/_v1/<path> and clients/_v2/<path>.
   - The Official Modpacks are asked for as clients/_modpacks/<path>: they come from GitHub's raw file server,
     which sends them as plain text, so they're handed back as web pages.
   Bump VERSION to drop the saved launcher files (saved games are kept). */
const VERSION = "25";
const SHELL = "nesyx-shell-v" + VERSION, GAMES = "feather-games-v1";
const EXTRAS = "https://eaglercraftlaunchers.github.io/featherlauncher-clientextras/";
/* keep in step with window.VERSIONS1 / VERSIONS2 in js/clients.js */
const V1 = "https://eaglercraftlaunchers.github.io/featherlauncher-versions1/";
const V2 = "https://eaglercraftlaunchers.github.io/featherlauncher-versions2/";
/* keep in step with window.MODPACKS in js/clients.js */
const MODPACKS = "https://raw.githubusercontent.com/BeaconLauncher/BeaconLauncher.github.io/b6ee4b09a233fa46d6ea21c7f105f6c0fbc60893/mc/modpacks/";
const CORE = ["./", "index.html", "versions.html", "installations.html", "client.html", "play.html", "launch.html", "discover.html", "settings.html", "about.html",
  "stats.html", "friends.html", "skins.html", "worlds.html", "servers.html", "mods.html", "modpacks.html", "texturepacks.html", "manifest.webmanifest",
  "css/launcher.css", "images/app/nesyx-icon.svg", "js/clients.js", "js/launcher.js", "js/dropdown.js", "js/client-sizes.js", "js/gameload.js", "js/offline.js", "js/servers.js",
  "js/topservers.js", "js/servers-page.js", "js/hylex.js", "js/plays.js", "js/friends.js", "js/chat.js", "js/chatfilter.js", "js/skins.js", "js/gamesettings.js", "js/worlds.js", "js/worlds-cloud.js", "js/extras.js", "css/extras.css", "js/account.js", "js/account-config.js", "js/move.js",
  "data/servers.json", "data/hylex-mods.json",
  "fonts/outfit-latin.woff2", "fonts/silkscreen-400.woff2", "fonts/silkscreen-700.woff2",
  "images/logo.png", "images/favicon.png", "images/pill-icon.png", "images/feather-hero.svg", "images/home-bg.png", "images/bg/classic-soft.jpg",
  "images/app/icon-192.png", "images/app/icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith("feather-shell-") || k.startsWith("nesyx-shell-")) && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const scope = new URL(self.registration.scope);
const inScope = u => u.origin === scope.origin && u.pathname.startsWith(scope.pathname);
const rel = u => u.pathname.slice(scope.pathname.length);

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (!inScope(url)) return;
  const path = rel(url);
  if (path.startsWith("clients/_extras/")) e.respondWith(game(req, EXTRAS + path.slice("clients/_extras/".length) + url.search));
  else if (path.startsWith("clients/_v1/")) e.respondWith(game(req, V1 + path.slice("clients/_v1/".length) + url.search));
  else if (path.startsWith("clients/_v2/")) e.respondWith(game(req, V2 + path.slice("clients/_v2/".length) + url.search));
  else if (path.startsWith("clients/_modpacks/")) e.respondWith(game(req, MODPACKS + path.slice("clients/_modpacks/".length)));
  else if (path.startsWith("clients/")) e.respondWith(game(req, req.url));
  else e.respondWith(shell(req));
});

/* launcher files: network first, saved copy when offline */
async function shell(req){
  const c = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") c.put(req, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await c.match(req) || await c.match(req, {ignoreSearch: true});
    if (hit) return hit;
    if (req.mode === "navigate") return (await c.match("index.html")) || Response.error();
    return Response.error();
  }
}

/* games: saved copy first; the first play saves it */
const checked = new Set();
async function game(req, from){
  const c = await caches.open(GAMES), key = req.url.split("?")[0];
  const hit = await c.match(key);
  if (hit){
    /* once per session, ask the server whether the game changed (a 304 costs nothing); a new copy is used next time */
    if (!checked.has(key) && self.navigator.onLine !== false){
      checked.add(key);
      const tag = hit.headers.get("ETag");
      if (tag) fetch(from.split("?")[0], {headers: {"If-None-Match": tag}, cache: "no-store", mode: "cors"})
        .then(r => r.status === 200 ? save(c, key, r) : null).catch(() => {});
    }
    return hit;
  }
  try {
    const res = await fetch(from === req.url ? req : from, from === req.url ? undefined : {mode: "cors"});
    if (!res.ok) return res;
    const copy = res.clone();
    save(c, key, copy).catch(() => {});
    return from === req.url ? res : rewrap(res);
  } catch (err) {
    if (req.mode === "navigate" || req.destination === "iframe") return notSaved();
    return Response.error();
  }
}
/* a game from the second site, as a same-origin response (so it can be shown in the launcher's frame) */
function rewrap(res){
  const h = new Headers();
  for (const k of ["Content-Type", "ETag", "Last-Modified"]) if (res.headers.get(k)) h.set(k, res.headers.get(k));
  /* GitHub's raw file server sends pages as plain text */
  if (res.url.startsWith(MODPACKS) && /\.html$/.test(new URL(res.url).pathname)) h.set("Content-Type", "text/html; charset=utf-8");
  return new Response(res.body, {status: res.status, statusText: res.statusText, headers: h});
}
async function save(c, key, res){
  if (res.status !== 200) return;
  await c.put(key, rewrap(res));
}
/* the download failed and there's no saved copy. Only say "offline" when the device is: a dropped or blocked
   download on a working connection (school filters, a flaky network) gets its own message and a Try again button. */
function notSaved(){
  const offline = self.navigator.onLine === false;
  const title = offline ? "This version isn't saved yet" : "Couldn't download this version";
  const text = offline ? "You're offline. Play it once while you're online and it's saved on this device, so it works without the internet next time."
    : "The download didn't finish. Check your connection (or a network filter that blocks github.io) and try again.";
  return new Response(`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#050505;color:#f7f7f7;font:16px system-ui,sans-serif;text-align:center">
<div style="max-width:420px;padding:24px"><h1 style="font-size:22px;margin:0 0 10px">${title}</h1>
<p style="color:#b8aecd;margin:0 0 18px">${text}</p>
<button onclick="location.reload()" style="font:inherit;font-weight:600;color:#fff;background:#7c4dff;border:0;border-radius:999px;padding:10px 22px;cursor:pointer">Try again</button></div>`,
    {status: 200, headers: {"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"}});
}
