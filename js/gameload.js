/* FeatherLauncher loading screen for hosted games.
   L_mountGame(wrap, {name, sub, src}) shows the loading screen in `wrap`, downloads the game page
   with a progress bar, then puts the game in an iframe (served from the browser's cache) and fades
   the loading screen out once the game page has loaded. Returns the iframe. */
(function () {
  const esc = v => String(v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + " MB";
  const TIPS = [
    "Big clients can take a moment the first time. After that they load from your browser's cache.",
    "Worlds are saved in this browser, so you can pick up where you left off.",
    "Press F11 or use Fullscreen for the best view.",
    "Stuck on a black screen? Click inside the game once to give it the keyboard."
  ];
  /* shown instead in Performance mode (slower devices) */
  const LITE_TIP = "Slower device? In the game's Options > Video Settings, set Render Distance to 2-4 chunks and Graphics to Fast.";

  /* clients on the second site are asked for through this site (clients/_extras/...) when the app's service worker
     (sw.js) is running, so they're saved for offline play like the others */
  const EXTRAS = "https://eaglercraftlaunchers.github.io/featherlauncher-clientextras/";
  /* the Official Modpacks come from GitHub's raw file server (window.MODPACKS in js/clients.js), which sends them as
     plain text: the service worker hands them back as clients/_modpacks/... web pages, and without it the downloaded
     page is shown from memory (a blob: link) instead */
  const MODPACKS = window.MODPACKS || "\u0000";
  /* the older versions on the third and fourth sites (window.VERSIONS1 / VERSIONS2) go through the app like the second site */
  const V1 = window.VERSIONS1 || "\u0000", V2 = window.VERSIONS2 || "\u0000";
  const sw = () => navigator.serviceWorker && navigator.serviceWorker.controller;
  const viaApp = u => !sw() ? u : u.startsWith(EXTRAS) ? "clients/_extras/" + u.slice(EXTRAS.length)
    : u.startsWith(V1) ? "clients/_v1/" + u.slice(V1.length) : u.startsWith(V2) ? "clients/_v2/" + u.slice(V2.length)
    : u.startsWith(MODPACKS) ? "clients/_modpacks/" + u.slice(MODPACKS.length) : u;
  /* the shared game settings: also on pages that don't load launcher.js (launch.html) */
  if (!window.FGame && document.currentScript) { const sc = document.createElement("script"); sc.src = document.currentScript.src.replace(/gameload\.js.*$/, "gamesettings.js?v=1"); document.head.appendChild(sc); }
  /* "Clear game cache" (play.html's ... menu): drops this client's downloaded game files from the app's saved
     copy (sw.js, feather-games-v1), so the next start downloads them fresh. Worlds, settings and the profile live in
     the browser's own storage (IndexedDB / localStorage) and are left alone. Resolves with how many files were removed. */
  window.L_clearGameCache = async function (src) {
    if (!window.caches) return 0;
    const page = new URL(viaApp(src.split("?")[0]), location.href).href;
    const dir = page.slice(0, page.lastIndexOf("/") + 1);
    /* only a client's own folder, never a shared one like clients/ or clients/_extras/ */
    const own = /\/clients\/(?:_(?:extras|v1|v2|modpacks)\/)?[^/]+\//.test(new URL(dir).pathname);
    const parts = new Set([page, ...(((window.CLIENT_FILES || {})[src.split("?")[0]] || {}).epw || []).map(u => new URL(viaApp(u), location.href).href)]);
    let n = 0;
    for (const name of await caches.keys()) {
      if (!name.startsWith("feather-games-")) continue;
      const c = await caches.open(name);
      for (const req of await c.keys()) {
        const u = req.url.split("?")[0];
        if (own ? u.startsWith(dir) : parts.has(u)) { await c.delete(req); n++; }
      }
    }
    return n;
  };
  window.L_mountGame = function (wrap, opt) {
    const sizes = window.CLIENT_SIZES || {};
    const total = sizes[opt.src.split("?")[0]] || 0;
    opt = Object.assign({}, opt, {src: viaApp(opt.src)});
    const box = document.createElement("div");
    box.className = "gload";
    box.setAttribute("role", "status");
    box.innerHTML = `<div class="gl-card">
        <div class="gl-logo"><img src="images/feather-hero.svg" alt=""></div>
        <div class="gl-name">${esc(opt.name)}</div>
        ${opt.sub ? `<div class="gl-sub">${esc(opt.sub)}</div>` : ""}
        <div class="gl-bar${total ? "" : " busy"}"><i></i></div>
        <div class="gl-text">Getting the game ready...</div>
        <div class="gl-tip">${esc(document.documentElement.classList.contains("lite") ? LITE_TIP : TIPS[Math.floor(Math.random() * TIPS.length)])}</div>
      </div>`;
    wrap.appendChild(box);
    const bar = box.querySelector(".gl-bar"), fill = bar.querySelector("i"), text = box.querySelector(".gl-text");
    const frame = document.createElement("iframe");
    frame.title = opt.name;
    frame.setAttribute("allow", "fullscreen; pointer-lock; autoplay; gamepad");
    frame.setAttribute("allowfullscreen", "");
    frame.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0";
    wrap.insertBefore(frame, box);

    /* a page GitHub sends as plain text: keep what's downloaded and show it from memory */
    const asText = opt.src.startsWith(MODPACKS), kept = [];
    let shown = false;
    const start = () => {
      if (shown) return; shown = true;
      text.textContent = "Starting the game...";
      bar.classList.remove("busy"); fill.style.width = "100%";
      frame.addEventListener("load", () => setTimeout(() => {
        box.classList.add("done");
        setTimeout(() => box.remove(), 500);
      }, 350), {once: true});
      if (asText){
        if (!kept.length){ text.textContent = "Couldn't download the game. Check your connection and try again."; bar.classList.add("busy"); return; }
        frame.src = URL.createObjectURL(new Blob(kept, {type: "text/html"}));
        kept.length = 0;
      } else frame.src = opt.src;
    };

    /* download the page first so the bar can show real progress; the iframe then reads it from the cache */
    (async () => {
      try {
        /* clients whose assets are split into parts (CLIENT_FILES[src].epw) download those too, so the game finds them cached */
        const page = opt.src.split("?")[0], extra = ((window.CLIENT_FILES || {})[page] || {}).epw || [];
        let got = 0;
        for (const url of [page, ...extra.map(p => page.replace(/[^/]*$/, "") + p)]) {
          const res = await fetch(url);
          if (!res.ok || !res.body) throw 0;
          const reader = res.body.getReader();
          for (;;) {
            const {done, value} = await reader.read();
            if (done) break;
            got += value.length;
            if (asText) kept.push(value);
            if (total){ fill.style.width = Math.min(100, got / total * 100).toFixed(1) + "%"; text.textContent = `Downloading ${mb(got)} of ${mb(total)}`; }
            else text.textContent = `Downloading ${mb(got)}`;
          }
        }
      } catch (e) { kept.length = 0; }
      /* bring the game's own settings up to date with the shared ones (js/gamesettings.js) before it starts */
      try { await Promise.race([window.FGame ? window.FGame.sync() : Promise.resolve(), new Promise(ok => setTimeout(ok, 4000))]); } catch (e) {}
      start();
    })();
    return frame;
  };
})();
