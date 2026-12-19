/* FeatherLauncher's main address is featherlauncher.pages.dev (Cloudflare Pages). This runs first on every launcher page
   and only does anything on the old copies: GitHub Pages (eaglercraftlaunchers.github.io/featherlauncher/), the Cloudflare
   Worker copy (featherlauncher.eaglercraftlaunchers.workers.dev) and Vercel (featherlauncher.vercel.app, paused until Jan 17 2027 for going over its free limits):
   - A new visitor (nothing saved on the old address yet) is sent straight to the same page on the new site, keeping the query and #hash.
   - A returning player keeps using github.io, because the browser keeps each site's worlds, skins, settings and saved
     versions apart, and none of it would be on the new site. They get a banner instead, with a link to back up their
     worlds (worlds.html) and a link to the same page on the new site.
   "Saved anything" means any localStorage key or any IndexedDB database on the old address
   (on github.io the clientextras and versions sites share that address, so their saves count too). */
(function () {
  const HOME = "featherlauncher.pages.dev";
  const OLD = {"eaglercraftlaunchers.github.io": "/featherlauncher/", "featherlauncher.eaglercraftlaunchers.workers.dev": "/", "featherlauncher.vercel.app": "/"};
  const BASE = OLD[location.hostname];
  if (!BASE || !location.pathname.startsWith(BASE)) return;
  const target = "https://" + HOME + "/" + location.pathname.slice(BASE.length) + location.search + location.hash;
  const go = () => location.replace(target);

  let stored = 1;
  try { stored = localStorage.length; } catch (e) {}
  if (stored) return banner();

  /* nothing in localStorage: look for IndexedDB saves (worlds) before sending them away; hide the page meanwhile */
  const root = document.documentElement;
  root.style.visibility = "hidden";
  const show = () => { root.style.visibility = ""; banner(); };
  const timer = setTimeout(show, 1500);
  let p = null;
  try { p = indexedDB && indexedDB.databases ? indexedDB.databases() : null; } catch (e) {}
  if (!p) { clearTimeout(timer); return go(); } /* browser can't list them; with no localStorage this is a new visitor */
  p.then(dbs => { clearTimeout(timer); dbs && dbs.length ? show() : go(); }, () => { clearTimeout(timer); go(); });

  function banner() {
    try { if (sessionStorage.getItem("fl-move-hide-cf")) return; } catch (e) {}
    const add = () => {
      if (document.getElementById("flMove")) return;
      const d = document.createElement("div");
      d.id = "flMove";
      d.setAttribute("role", "status");
      d.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);width:min(760px,calc(100% - 24px));box-sizing:border-box;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.4);z-index:9999;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 14px;" +
        "padding:10px 40px 10px 14px;background:#1f6feb;color:#fff;font:600 14px/1.4 system-ui,sans-serif;text-align:center";
      const a = "color:#fff;background:rgba(0,0,0,.25);padding:4px 10px;border-radius:6px;text-decoration:none;white-space:nowrap";
      d.innerHTML = '<span>FeatherLauncher has moved to <b>' + HOME + '</b>. Your worlds and settings on this address don\'t move by themselves, so back up your worlds first, then open them on the new site.</span>' +
        '<a style="' + a + '" href="worlds.html">Back up worlds</a>' +
        '<a style="' + a + '" href="' + target.replace(/"/g, "&quot;") + '">Open the new site</a>' +
        '<button type="button" aria-label="Hide" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:0;color:#fff;font-size:20px;cursor:pointer">×</button>';
      d.querySelector("button").onclick = () => { d.remove(); try { sessionStorage.setItem("fl-move-hide-cf", "1"); } catch (e) {} };
      document.body.append(d);
    };
    document.body ? add() : document.addEventListener("DOMContentLoaded", add);
  }
})();
