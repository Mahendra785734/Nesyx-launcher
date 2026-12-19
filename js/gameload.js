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
  /* ---------- watching the game start ----------
     The game page is on this site, so the launcher can listen to what it writes to the console. That gives:
       - the game's last lines, kept in localStorage "featherapp.gamelog" so "Report a problem" (js/extras.js) can send
         where the game stopped and its errors (the first one, which is usually the cause, and the last one);
       - a note over the game when it stops with an error, or goes quiet for a minute before it has started, with a
         button for the same version's other build (opt.alt, e.g. 1.21.11 JS when WASM won't start) and one to report it.
     A game "has started" once it logs one of STARTED. Not every client logs one, so a game also counts as being
     played once the person has clicked or pressed a key in it: a quiet game someone is using is never called stuck.
     Before that, a quiet game first gets a small "click it once" hint, because many clients wait on a
     "press any key to enable sound" screen without logging anything. A crash (CRASH) gets the note even after start. */
  const LOG = "featherapp.gamelog", QUIET_MS = 60000, HINT_MS = 8000;
  /* 1.12.2+ say "Created: 1024x512x0 ...atlas", 1.8.8 and its clients "Created: 512x512 textures-atlas",
     the Beta/Indev/1.5.2 ports "-------- starting minecraft --------" */
  const STARTED = /Minecraft instance created|Sound engine started|OpenAL initialized|Created: \d+x\d+(?:x\d+)? \S*atlas|Game started|-{4,} ?starting minecraft ?-{4,}/i;
  /* the "press any key to enable sound" screen waits for a click with nothing logged: not stuck, just waiting */
  /* 1.8.8 and 1.12.2 clients log "Initializing sound engine..." and then show that screen inside the launcher */
  const SOUND_GATE = /Initializing audio context|Initializing sound engine/i;
  /* errors that mean the game can't start (a 404 or a warning while loading isn't one) */
  const FATAL = /Loader\w*: \[ERROR\]|Crash Report|CompileError|RuntimeError|LinkError|out of memory|Failed to download|is invalid|not supported|Game Crashed|main thread has exited/i;
  /* errors that end a game that was already running */
  const CRASH = /main thread has exited|Game Crashed|---- Minecraft Crash Report|ReportedException|out of memory/i;
  const ERR = /\[(?:ERROR|FATAL)\]|\/ERROR\]|\/FATAL\]|Exception|CompileError|RuntimeError|LinkError|out of memory|Failed to download|is invalid|not supported|Game Crashed|crash report|main thread has exited/i;
  /* a line the game itself marks INFO or WARN is never an error, whatever words are in it
     (e.g. "[main/INFO][UpdateService]: Update service is not supported on this client", logged by every 1.8.8 client) */
  const INFO = /\[(?:[^\]\/]*\/)?(?:INFO|WARN|DEBUG)\]/;
  /* the client's own step markers (e.g. 1.21.11's "[MC-INIT] phase 3") go to console.error but aren't errors,
     and some ERROR lines are only a report about the device ("32-bit HDR linear filter support: false") */
  const NOT_ERR = /^\[(?:MC-INIT|MC-CLINIT-\d+|MAIN)\]|Failed to read \/assets\/minecraft\/lang\/deprecated\.json|Failed to load resource|Permissions policy violation|GL Driver Message|Autofocus|support: (?:true|false)$|Error saving option/i;
  const isErr = (kind, text) => !NOT_ERR.test(text) && (kind === "throw" || kind === "reject" || (!INFO.test(text) && ERR.test(text)));
  const clip = (s, n) => { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
  const fmtArg = a => {
    try {
      if (a instanceof Error || (a && typeof a === "object" && typeof a.message === "string" && a.message)) return (a.name || "Error") + ": " + a.message;
      if (a && typeof a === "object") {
        const j = JSON.stringify(a);
        /* an object with nothing to show (e.g. a rejected promise's {}): say what it is instead of "{}" */
        if (!j || j === "{}") { const t = Object.prototype.toString.call(a).slice(8, -1); return t === "Object" ? (a.constructor && a.constructor.name || "Object") + " (no details)" : t; }
        return j;
      }
      return a === undefined ? "undefined" : String(a);
    } catch (e) { return String(a); }
  };

  function watchGame(frame, wrap, opt) {
    const rec = {id: opt.id || opt.src.split("?")[0], vid: opt.versionId || "", name: opt.name, sub: opt.sub || "", at: Date.now(), lines: [], err: "", err1: "", started: false, played: false, stalled: false, crashed: false};
    let lastAt = Date.now(), saveT = 0, tick = 0, note = null, hint = null;
    const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(LOG, JSON.stringify(rec)); } catch (e) {} }, 300); };
    const drop = el => { if (el) el.remove(); return null; };
    save();
    const line = (kind, text) => {
      text = clip(text, 220);
      if (!text) return;
      lastAt = Date.now(); hint = drop(hint);
      rec.lines.push(text); if (rec.lines.length > 6) rec.lines.shift();
      if (isErr(kind, text)){
        rec.err = text; if (!rec.err1) rec.err1 = text;
        /* a rejected promise is often harmless (a sound that couldn't play, a server that didn't answer): kept for the report only */
        if (CRASH.test(text)){ rec.crashed = true; show("error"); }
        else if (!rec.started && (FATAL.test(text) || (kind === "throw" && !rec.played))) show("error");
      }
      if (!rec.started && STARTED.test(text)){ rec.started = true; stop(); }
      /* the game moved on after being called stuck: take the note away, and keep watching if it still hasn't started */
      if (note && note.dataset.kind === "stuck"){ note = drop(note); rec.stalled = false; if (!rec.started && !rec.played) start(); }
      save();
    };
    /* once the person clicks or types in the game, they're playing it: stop watching for "stuck" */
    const touched = () => {
      if (rec.played) return;
      rec.played = true; stop(); save();
      if (note && note.dataset.kind === "stuck"){ note = drop(note); rec.stalled = false; }
    };
    /* hook the game's window each time a new document commits in the frame (the first one is about:blank).
       While the page loads this runs every few ms, so the console is wrapped before the game's own scripts
       keep a copy of console.log (the older ports do, and their lines were missed when hooked at "load") */
    const hook = () => {
      let w; try { w = frame.contentWindow; if (!w || w.__featherWatch || w.location.href === "about:blank") return; } catch (e) { return; }
      w.__featherWatch = true;
      for (const k of ["log", "info", "warn", "error"]) {
        const orig = w.console[k];
        w.console[k] = function () { try { line(k, Array.prototype.map.call(arguments, fmtArg).join(" ")); } catch (e) {} return orig.apply(this, arguments); };
      }
      w.addEventListener("error", e => line("throw", e.error ? fmtArg(e.error) : e.message));
      w.addEventListener("unhandledrejection", e => line("reject", "Unhandled: " + fmtArg(e.reason)));
      for (const ev of ["pointerdown", "keydown", "touchstart"]) w.addEventListener(ev, touched, true);
    };
    const early = setInterval(hook, 15);
    /* the quiet minute counts from when the game page has loaded (the download before it has its own progress bar) */
    let loaded = false;
    frame.addEventListener("load", () => { hook(); try { if (frame.contentWindow.location.href !== "about:blank" && !loaded){ loaded = true; lastAt = Date.now(); setTimeout(() => clearInterval(early), 3000); } } catch (e) {} });
    const stop = () => { clearInterval(tick); tick = 0; hint = drop(hint); };
    const start = () => {
      if (tick) return;
      lastAt = Date.now();
      tick = setInterval(() => {
        hook();
        if (rec.started || rec.played){ stop(); return; }
        const last = rec.lines[rec.lines.length - 1] || "", quiet = Date.now() - lastAt;
        if (!loaded) return;
        /* quiet for a few seconds: it may be waiting on a click (sound screen), so say so before anything else */
        if (!hint && !note && quiet > (SOUND_GATE.test(last) ? 4000 : HINT_MS)){
          hint = document.createElement("div"); hint.className = "gwarn hint"; hint.setAttribute("role", "status");
          hint.innerHTML = SOUND_GATE.test(last) ? "<p>Click the game once to start it. It's waiting for a click to turn the sound on.</p>"
            : "<p>Still loading. If the game shows \"press any key\" or looks paused, click it once.</p>";
          wrap.appendChild(hint);
        }
        /* a game that hasn't logged anything at all is most likely on that screen too (the older ports log nothing before it) */
        if (quiet > QUIET_MS && last && !SOUND_GATE.test(last)){ rec.stalled = true; save(); show("stuck"); }
      }, 500);
    };
    start();
    function show(kind){
      if (note){ if (kind !== "error" || note.dataset.kind === "error") return; note = drop(note); }
      stop();
      note = document.createElement("div");
      note.className = "gwarn"; note.dataset.kind = kind; note.setAttribute("role", "alert");
      const head = kind === "error" ? esc(opt.name) + (rec.crashed ? " crashed" : " stopped with an error") : esc(opt.name) + " looks stuck";
      const body = kind === "error" ? `<code>${esc(clip(rec.err, 160))}</code>` : "Nothing has happened for a minute while it starts. It may still finish, or it may not work on this device.";
      const alt = opt.alt ? `<a class="btn play sm" href="${esc(opt.alt.href)}">Try the ${esc(opt.alt.label)} build</a>` : "";
      note.innerHTML = `<strong>${head}</strong><p>${body}</p><div class="gw-acts">${alt}<button class="btn ghost sm" type="button" data-gw="report">Report it</button><button class="btn ghost sm" type="button" data-gw="close">${kind === "error" ? "Close" : "Keep waiting"}</button></div>`;
      if (!window.L_report) note.querySelector('[data-gw="report"]').hidden = true;
      note.addEventListener("click", e => {
        const b = e.target.closest("[data-gw]"); if (!b) return;
        if (b.dataset.gw === "report" && window.L_report) window.L_report(opt.versionId || "");
        if (b.dataset.gw === "close"){
          note = drop(note);
          /* still starting: keep watching, so a stuck game gets the note again after another quiet minute */
          if (kind === "stuck" && !rec.started && !rec.played){ rec.stalled = false; save(); start(); }
        }
      });
      wrap.appendChild(note);
    }
  }
  /* the last game's start-up record for "Report a problem": null if it's older than 3 hours */
  window.L_gameLog = function () {
    try { const r = JSON.parse(localStorage.getItem(LOG) || "null"); return r && Date.now() - r.at < 3 * 3600e3 ? r : null; } catch (e) { return null; }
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

    watchGame(frame, wrap, opt);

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
