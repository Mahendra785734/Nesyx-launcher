/* Shared launcher shell: sidebar, top bar, background art, player, settings storage.
   Every page loads clients.js then this file, and sets <body data-page="...">. */
{
/* css/extras.css (favorites, search, What's new, Report a problem) loads with launcher.css through @import */
/* a brand-new visitor (nothing saved yet), checked before any page saves something; js/extras.js uses it for What's new */
try { window.L_fresh = !Object.keys(localStorage).some(k => k.startsWith("eag.") || k.startsWith("featherapp.")); } catch (e) { window.L_fresh = false; }
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const store = {get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const esc = v => String(v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slug = id => String(id).replace(/[^A-Za-z0-9]+/g, "-");
const list = window.VERSIONS;
const byId = id => list.find(v => v.id === id);
const bySlug = s => list.find(v => slug(v.id) === s);
const state = {
  /* the Home version (what Play Now launches) only changes in Settings or with "Show on Home"; 26.3 by default */
  home: byId(store.get("eag.home")) || list[0],
  pref: store.get("eag.build") === "JS" ? "JS" : "WASM",
  mode: store.get("eag.mode") === "page" ? "page" : "tab",
  name: store.get("eag.name") || "Player",
  last: store.get("eag.last") || "",
  busy: false
};
/* game versions: a client whose builds have a "ver" (e.g. Astra 1.8.8 and 1.12.2) gets a version
   dropdown on its card. The pick is remembered per client. */
const vers = v => [...new Set(v.builds.map(b => b.ver).filter(Boolean))];
const pickedVer = {}; try { Object.assign(pickedVer, JSON.parse(store.get("eag.vers") || "{}")); } catch (e) {}
const verOf = v => { const vs = vers(v); return vs.includes(pickedVer[v.id]) ? pickedVer[v.id] : vs[0]; };
const setVer = (v, ver) => { pickedVer[v.id] = ver; store.set("eag.vers", JSON.stringify(pickedVer)); };
const buildsOf = v => { const ver = verOf(v); return ver ? v.builds.filter(b => b.ver === ver) : v.builds; };
/* the preferred runtime (WASM/JS), but a build that can actually be played wins over one that's "coming soon" */
const build = v => { const bs = buildsOf(v), ok = bs.filter(b => b.local || b.play); return ok.find(b => b.label === state.pref) || ok[0] || bs.find(b => b.label === state.pref) || bs[0]; };
const bName = b => [b.ver, b.label].filter(Boolean).join(" ");
const buildSlug = (v, b) => slug(v.id + (b.ver ? "-" + b.ver : "") + (b.label ? "-" + b.label : "")).toLowerCase();
const findBuild = s => { for (const v of list) for (const b of v.builds) if (buildSlug(v, b) === s) return {v, b}; return null; };
/* ---------- favorites and recently played ----------
   Kept as "eag.favs" and "eag.recent" (JSON lists), so they sync to your account like other settings.
   An item is a version {k:"v", id} or a server {k:"s", name, address, icon}. A recent server also keeps
   via, the client it was joined with ("<version id>|<game version>", like eag.joinver). */
const jget = (k, d) => { try { const x = JSON.parse(store.get(k)); return Array.isArray(x) ? x : d; } catch (e) { return d; } };
const itemKey = it => it.k + ":" + (it.k === "s" ? it.address : it.id);
const cleanItem = it => it.k === "s" ? {k: "s", name: String(it.name || it.address).slice(0, 60), address: String(it.address).slice(0, 200), icon: it.icon ? String(it.icon).slice(0, 300) : ""} : {k: "v", id: String(it.id)};
const favs = {
  all: () => jget("eag.favs", []).filter(f => f && (f.k === "s" ? f.address : byId(f.id))),
  has: it => favs.all().some(f => itemKey(f) === itemKey(it)),
  toggle(it){
    const key = itemKey(it), a = jget("eag.favs", []), on = a.some(f => itemKey(f) === key);
    store.set("eag.favs", JSON.stringify(on ? a.filter(f => itemKey(f) !== key) : [cleanItem(it), ...a].slice(0, 30)));
    document.dispatchEvent(new CustomEvent("eag-favs"));
    return !on;
  }
};
const recent = {
  all: () => jget("eag.recent", []).filter(r => r && (r.k === "s" ? r.address : byId(r.id))),
  add(it){
    const key = itemKey(it), r = Object.assign(cleanItem(it), {t: Date.now()});
    if (it.via) r.via = String(it.via).slice(0, 60);
    store.set("eag.recent", JSON.stringify([r, ...jget("eag.recent", []).filter(x => x && itemKey(x) !== key)].slice(0, 12)));
  }
};
/* ---------- installations ----------
   Clients marked catalog:true in js/clients.js live on the Installations page and only show on the Versions page
   once a player adds them. Kept as "eag.installs" (a JSON list of ids), so it syncs to the account like other settings. */
const installs = {
  all: () => jget("eag.installs", []).filter(id => byId(id)),
  has: id => installs.all().includes(id),
  add(id){ if (!byId(id) || installs.has(id)) return; store.set("eag.installs", JSON.stringify([id, ...installs.all()])); document.dispatchEvent(new CustomEvent("eag-installs")); },
  remove(id){ store.set("eag.installs", JSON.stringify(installs.all().filter(x => x !== id))); document.dispatchEvent(new CustomEvent("eag-installs")); }
};
/* shown on the Versions page: everything that isn't in the Installations catalog, plus what the player added */
const shown = v => !v.catalog || installs.has(v.id);
/* someone whose Home version moved to the catalog keeps it on their Versions page */
if (state.home.catalog && store.get("eag.home") && !installs.has(state.home.id)) installs.add(state.home.id);
/* the star button that pins a version or server to Home (any page can put one in its markup) */
const starBtn = (it, cls) => { const on = favs.has(it), nm = it.k === "s" ? it.name : (byId(it.id) || {}).name;
  return `<button type="button" class="fav${cls ? " " + cls : ""}" data-fav="${esc(JSON.stringify(cleanItem(it)))}" aria-pressed="${on}" aria-label="${on ? "Unpin" : "Pin"} ${esc(nm || "")} ${on ? "from" : "to"} Home" title="${on ? "Pinned to Home" : "Pin to Home"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/></svg></button>`; };
/* where Play goes: the local copy inside this site if there is one, else eaglercraft.com */
/* hosted builds, and clients whose files aren't added yet (no play link), open play.html */
/* Where a Play link goes. Games open inside the launcher only when "Open inside launcher" is on
   (the toggle on the Versions info card); otherwise a hosted game opens on its own in a new tab. */
const soloHref = (v, b) => "launch.html#" + buildSlug(v, b); /* the game on its own, with the loading screen */
const playHref = (v, b) => b.isolated ? L_isoHref(b) : b.local ? (state.mode === "page" ? "play.html#" + buildSlug(v, b) : soloHref(v, b)) : !b.play ? "play.html#" + buildSlug(v, b) : b.play;
const page = document.body.dataset.page;
/* running as the installed app (its own window), see manifest.webmanifest and sw.js */
const APP = matchMedia("(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)").matches || navigator.standalone === true;

/* ---------- shell markup ---------- */
const ICON = {
  user:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6z"/></svg>',
  home:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3 3 10v10h6v-6h6v6h6V10z"/></svg>',
  grid:'<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="2.5"/><rect x="13" y="3" width="8" height="8" rx="2.5"/><rect x="3" y="13" width="8" height="8" rx="2.5"/><rect x="13" y="13" width="8" height="8" rx="2.5"/></svg>',
  gear:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10.3 2h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9L2 13.7v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7"/></svg>',
  info:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m-1 8h2v8h-2zm0-4h2v2h-2z"/></svg>',
  play:'<span class="dot"><svg viewBox="0 0 12 12" fill="#fff"><path d="M3 1.5 10 6 3 10.5z"/></svg></span>',
  server:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1m0 10h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1m3-7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m0 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3"/></svg>',
  out:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 3h8v2H5v14h8v2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2m11.6 4.6L21 12l-4.4 4.4-1.4-1.4 2-2H9v-2h8.2l-2-2z"/></svg>',
  discover:'<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M12 1.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21m0 2.2a8.3 8.3 0 1 0 0 16.6 8.3 8.3 0 0 0 0-16.6"/><path d="M16.6 7.4 14 14 7.4 16.6 10 10zm-2.6 2.6-2.9 1.1-1.1 2.9 2.9-1.1z"/></svg>',
  app:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/></svg>',
  world:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 21 7v10l-9 5-9-5V7zm0 2.3L5.3 8 12 11.7 18.7 8zM5 9.7v6.1l6 3.4v-6.2zm14 0-6 3.3v6.2l6-3.4z"/></svg>',
  skin:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.5 3h7l5.5 3.2-2 4.3-2.5-1.2V21h-9V9.3L5 10.5 3 6.2z"/></svg>',
  friends:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="3.6"/><path d="M2 20c0-3.8 3.1-6 7-6s7 2.2 7 6z"/><circle cx="17" cy="9" r="2.8"/><path d="M17.6 13.1c2.7.3 4.4 2.1 4.4 4.9h-4.3c0-1.9-.7-3.6-2-4.7.6-.1 1.2-.2 1.9-.2"/></svg>',
  search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  log:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2m8 1.8V8h4.2zM7.5 11v2h9v-2zm0 4v2h9v-2zm0-8v2h5V7z"/></svg>',
  dl:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 3h2v10l3.5-3.5 1.4 1.4L12 16.8l-5.9-5.9 1.4-1.4L11 13zM4 19h16v2H4z"/></svg>'
};
const cur = p => page === p ? ' aria-current="page"' : "";
const app = $(".app");
app.insertAdjacentHTML("afterbegin", `
  <div class="bg" aria-hidden="true"><canvas id="bgA"></canvas><canvas id="bgB" style="opacity:0"></canvas></div>
  <nav class="rail" aria-label="Launcher">
    <a href="index.html" aria-label="Nesyx Launcher home"><span class="brand-mark" aria-hidden="true">N</span><span class="brand-word">NESYX</span></a>
    <div class="rgroup"><a class="ibtn" href="settings.html#profile" aria-label="Settings" data-tip="Settings"${cur("settings")}>${ICON.gear}</a><button class="ibtn" type="button" id="railSearch" aria-label="Search (Ctrl K)" data-tip="Search  ·  Ctrl K" aria-keyshortcuts="Control+K /">${ICON.search}</button></div>
    <div class="navg">
    <div class="rgroup"><a class="ibtn" href="index.html" aria-label="Home" data-tip="Home"${cur("home")}>${ICON.home}</a></div>
    <div class="rgroup">
      <a class="ibtn" href="versions.html" aria-label="All versions" data-tip="All versions"${cur("versions") || cur("client") || cur("installations")}>${ICON.grid}</a>
      <button class="ibtn" type="button" id="railNews" aria-label="Update log" data-tip="Update log">${ICON.log}</button>
      <a class="ibtn" href="discover.html" aria-label="Discover mods, texture packs and servers" data-tip="Discover content"${cur("discover") || cur("servers")}>${ICON.discover}</a>
    </div>
    <div class="rgroup"><a class="ibtn" href="friends.html" aria-label="Friends" data-tip="Friends"${cur("friends")}>${ICON.friends}</a></div>
    <div class="rgroup"><a class="ibtn" href="skins.html" aria-label="Skins" data-tip="Skins"${cur("skins")}>${ICON.skin}</a><a class="ibtn" href="worlds.html" aria-label="World backups" data-tip="World backups"${cur("worlds")}>${ICON.world}</a></div>
    </div>
    <div class="rgroup bottom"><button class="ibtn danger" type="button" id="railOut" aria-label="Sign out" data-tip="Sign out" hidden>${ICON.out}</button><a class="ibtn" href="about.html" aria-label="About and help" data-tip="About and help"${cur("about")}>${ICON.info}</a></div>
  </nav>`);
$(".main").insertAdjacentHTML("afterbegin", `
  <header class="top">
    <div class="pill"><span class="brand-pill" aria-hidden="true">N</span><div><small>NESYX LAUNCHER</small><b>${list.reduce((n, v) => n + v.builds.length, 0)} builds, ${list.length} versions</b></div></div>
    <div class="pill status" id="status"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8"/><path d="M12 12v7m-3-3 3 3 3-3"/></svg><div><b id="stTitle">Ready</b><small id="stSub">eaglercraft.com</small></div><span class="spin"></span></div>
    <button class="pill sbtn" type="button" id="searchBtn" aria-label="Search versions, clients, servers and mods" aria-keyshortcuts="Control+K /"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><div><small>Versions, servers, mods</small><b>Search</b></div><kbd>Ctrl K</kbd></button>
    ${APP ? "" : `<button class="inst" type="button" id="instApp" data-tip="Installs Nesyx Launcher as an app on this device.&#10;&#10;It opens in its own window, like a normal app. Every version you play is saved, so it works without the internet next time." aria-label="Install app: Nesyx Launcher in its own window, and versions you've played work offline">${ICON.app}<div><small>Own window, plays offline</small><b>Install app</b></div></button>`}
    <a class="user" href="settings.html#profile" aria-label="Edit profile"><span><b id="uName"></b><small id="uSub"></small></span><span class="avatar"><canvas id="ava" width="8" height="8"></canvas><img id="avaImg" alt="" referrerpolicy="no-referrer" hidden></span></a>
  </header>`);
document.body.insertAdjacentHTML("beforeend", `
  <div class="player" id="player" role="dialog" aria-modal="true" aria-labelledby="pTitle">
    <div class="bar"><strong id="pTitle"></strong><a class="btn play" id="pNew" target="_blank" rel="noopener">Open in new tab</a><button class="btn ghost" type="button" id="pFull">Fullscreen</button><button class="btn ghost" type="button" id="pReport" data-report="">Report a problem</button><button class="btn ghost" type="button" id="pClose">Close</button></div>
    <p class="note">If the game stays blank, the site doesn't allow being shown here. Use Open in new tab.</p>
    <iframe id="pFrame" title="Eaglercraft game" allow="fullscreen; pointer-lock; autoplay; gamepad" allowfullscreen></iframe>
  </div>
  <div class="toast" id="toast" role="status"></div>`);

/* ---------- pixel landscape art ---------- */
function rng(seed){let s = seed * 9301 + 49297; return () => (s = (s * 9301 + 49297) % 233280) / 233280;}
function shade(hex, f){const n = parseInt(hex.slice(1),16); return `rgb(${[n>>16,(n>>8)&255,n&255].map(x => Math.max(0,Math.min(255,Math.round(x*f))))})`;}
function paint(cv, sc, px){
  const W = cv.clientWidth || 300, H = cv.clientHeight || 200, P = px || Math.max(10, Math.round(W / 64));
  cv.width = Math.ceil(W / P); cv.height = Math.ceil(H / P);
  const g = cv.getContext("2d"), w = cv.width, h = cv.height, r = rng(sc.seed);
  const sky = g.createLinearGradient(0,0,0,h); sky.addColorStop(0, sc.sky2); sky.addColorStop(.7, sc.sky);
  g.fillStyle = sky; g.fillRect(0,0,w,h);
  g.fillStyle = sc.sun; g.fillRect(Math.round(w*.72), Math.round(h*.12), 4, 4);
  for (let i = 0; i < 5; i++){ g.fillStyle = "rgba(255,255,255,.55)"; const cx = Math.floor(r()*w), cy = Math.floor(r()*h*.3)+2; g.fillRect(cx,cy,6+Math.floor(r()*6),2); g.fillRect(cx+2,cy-1,4,1); }
  const layer = (base, amp, col, f) => { let y = base;
    for (let x = 0; x < w; x++){ if (r() < .3) y += Math.round((r()-.5)*amp*2); y = Math.max(h*.35, Math.min(h-2, y)); g.fillStyle = shade(col, f); g.fillRect(x, Math.round(y), 1, h); } };
  layer(h*.55, 1.5, sc.stone, .75);
  layer(h*.62, 1.2, sc.leaf, .7);
  let y = Math.round(h*.7); const tops = [];
  for (let x = 0; x < w; x++){
    if (r() < .25) y += r() < .5 ? -1 : 1; y = Math.max(Math.round(h*.6), Math.min(h-4, y)); tops.push(y);
    g.fillStyle = sc.grass; g.fillRect(x, y, 1, 1);
    g.fillStyle = sc.dirt; g.fillRect(x, y+1, 1, 3);
    g.fillStyle = sc.stone; g.fillRect(x, y+4, 1, h);
    if (r() < .08){ g.fillStyle = shade(sc.stone,.75); g.fillRect(x, y+5+Math.floor(r()*6), 1, 1); }
  }
  for (let t = 0; t < 6; t++){
    const x = Math.floor(r()*(w-6))+2, ty = tops[x];
    g.fillStyle = shade(sc.dirt, .8); g.fillRect(x, ty-4, 1, 4);
    g.fillStyle = sc.leaf; g.fillRect(x-2, ty-7, 5, 3); g.fillRect(x-1, ty-8, 3, 1);
  }
}
let front = $("#bgA"), back = $("#bgB"), bgScene = state.home.scene;
/* a page can set <body data-bg="images/..."> to use a fixed picture instead of the pixel art */
const bgImage = document.body.dataset.bg;
if (bgImage) $(".bg").classList.add("has-img");  /* the picture itself is set in launcher.css (.bg.has-img::before) */
/* background pictures you can pick in Settings. To add one: put the picture in images/bg/, add a line here,
   and add a matching html[data-bg="id"] rule at the end of launcher.css */
const BGS = [
  {id: "classic", name: "Classic", thumb: "images/bg/classic-thumb.jpg"},
  {id: "sunset", name: "Sunset River", thumb: "images/bg/sunset-thumb.jpg"},
  {id: "creaking", name: "Pale Garden", thumb: "images/bg/creaking-thumb.jpg"},
];
/* OLED theme shows the background picture "glitched": three copies of it (a dark mint-tinted base and two
   colour-split copies that jump now and then). They copy whatever picture launcher.css gives .bg::before */
function syncGlitch(){
  const bg = $(".bg"); if (!bg || !bg.classList.contains("has-img")) return;
  let g = bg.querySelector(".glitch");
  if (!g){ g = document.createElement("div"); g.className = "glitch"; g.innerHTML = "<i></i><i></i><i></i>"; bg.appendChild(g); }
  const url = getComputedStyle(bg, "::before").backgroundImage;
  g.querySelectorAll("i").forEach(i => { i.style.backgroundImage = url; });
}
function applyBgPick(){
  const id = store.get("eag.bg"), ok = BGS.some(b => b.id === id && id !== "classic");
  if (ok) document.documentElement.setAttribute("data-bg", id); else document.documentElement.removeAttribute("data-bg");
  syncGlitch();
}
function applyTheme(){
  if (store.get("eag.theme") === "oled") document.documentElement.setAttribute("data-theme", "oled"); else document.documentElement.removeAttribute("data-theme");
  syncGlitch();
}
syncGlitch();
document.addEventListener("eag-account", applyBgPick);
document.addEventListener("eag-account", applyTheme);  /* a synced pick from your account shows right away */
function setBg(sc, fade){
  bgScene = sc;
  if (!fade){ paint(front, sc); return; }
  paint(back, sc); back.style.opacity = 1; front.style.opacity = 0; [front, back] = [back, front];
}
const bgObserver = new ResizeObserver(() => paint(front, bgScene));
bgObserver.observe($(".bg"));

/* ---------- profile ---------- */
function drawAvatar(){
  /* uploaded profile picture (a small data URL, set on the Settings page), else the Google picture when signed in */
  const acct = window.EAG_ACCOUNT, pic = store.get("eag.avatar") || (acct && acct.user && acct.user.photo);
  $("#avaImg").hidden = !pic; $("#ava").hidden = !!pic;
  if (pic){ $("#avaImg").src = pic; return; }
  const g = $("#ava").getContext("2d");
  /* default head: an original blocky face in the classic default-skin colours (brown hair, tan skin, blue eyes), same for everyone */
  const skin = "#b8835e", hair = "#3a2713", eye = "#4656b0";
  const C = {H: hair, h: shade(hair, 1.35), s: skin, S: shade(skin, .82), l: shade(skin, 1.08), n: shade(skin, .7),
             w: "#f4f4f4", e: eye, m: "#7a3b2e", M: "#5a2a20"};
  const map = ["HhHHHhHH",
               "HHHhHHHH",
               "HsllllsH",
               "Hsssssss",
               "swesSews",
               "sssnnsss",
               "SsmMMmsS",
               "SSSssSSS"];
  map.forEach((row, y) => [...row].forEach((k, x) => { g.fillStyle = C[k]; g.fillRect(x, y, 1, 1); }));
}
/* Update log button in the sidebar: the What's new window with every update (js/extras.js) */
$("#railNews").addEventListener("click", () => { if (window.L_news) window.L_news(); });
function renderUser(){
  $("#uName").textContent = state.name;
  const acct = window.EAG_ACCOUNT;
$("#railOut").hidden = !(acct && acct.user);   /* Sign out button in the sidebar, only while signed in */
  const lv = byId(state.last);
  $("#uSub").textContent = lv ? `Last played ${lv.name.replace(/^Eaglercraft(X)? /, "")}` : "No games yet";
  drawAvatar();
}
function setStatus(v, b){
  if (state.busy) return;
  $("#stTitle").textContent = `Ready: ${v.name}`;
  const src = b && b.isolated ? "Opens in its own tab" : b && b.local ? "Runs in this launcher" : b && !b.play ? "Coming soon" : "eaglercraft.com";
  $("#stSub").textContent = b && bName(b) ? `${bName(b)} build · ${src}` : src;
}

/* ---------- launching ---------- */
function toast(m){const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 1800);}
let lastFocus = null;
function launch(v, b, e, forcePage){
  if (b.local || !b.play){
    if (e) e.preventDefault(); state.last = v.id; store.set("eag.last", v.id); recent.add({k: "v", id: v.id});
    /* builds that need their own tab (Bedrock) skip the launcher's frame and loading screen */
    if (b.isolated){ renderUser(); if (window.L_countPlay) L_countPlay(v, b);
      if (state.mode === "page" || forcePage) location.href = L_isoHref(b); else window.open(L_isoHref(b), "_blank", "noopener"); return; }
    if (b.local && state.mode !== "page" && !forcePage){ renderUser(); window.open(soloHref(v, b), "_blank", "noopener"); return; }
    location.href = "play.html#" + buildSlug(v, b); return;
  }
  state.last = v.id; store.set("eag.last", v.id); recent.add({k: "v", id: v.id}); renderUser();
  if (window.L_countPlay) L_countPlay(v, b);   /* hosted games are counted by play.html / launch.html instead */
  state.busy = true; $("#status").classList.add("busy");
  $("#stTitle").textContent = `Launching ${v.name}`; $("#stSub").textContent = bName(b) ? `${bName(b)} build` : "opening eaglercraft.com";
  clearTimeout(launch.t); launch.t = setTimeout(() => { state.busy = false; $("#status").classList.remove("busy"); setStatus(v, b); }, 2500);
  if (state.mode === "page" || forcePage){
    if (e) e.preventDefault();
    lastFocus = document.activeElement;
    $("#pTitle").textContent = v.name + (bName(b) ? " · " + bName(b) : "");
    $("#pNew").href = b.play; $("#pFrame").src = b.play; $("#pReport").dataset.report = v.id;
    $("#player").classList.add("open"); $("#pClose").focus();
  }
}
function closePlayer(){
  $("#player").classList.remove("open"); $("#pFrame").src = "about:blank";
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (lastFocus) lastFocus.focus();
}
function copy(u){ Promise.resolve().then(() => navigator.clipboard.writeText(u)).then(() => toast("Link copied"), () => toast(u)); }
document.addEventListener("click", e => {
  const t = e.target.closest("button,a"); if (!t) return;
  if (t.id === "pClose") closePlayer();
  if (t.id === "pFull"){ const f = $("#pFrame"); (f.requestFullscreen ? f.requestFullscreen() : Promise.reject()).catch(() => toast("Fullscreen isn't available here")); }
  if (t.dataset.copy) copy(t.dataset.copy);
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("#player").classList.contains("open")) closePlayer(); });


/* ---------- smooth page changes ----------
   Browsers with cross-page view transitions (recent Chrome/Edge, see launcher.css) cross-fade the content there.
   Others (and inside a frame, where those don't run) get a quick fade-out here while the next page loads, then a fade-in.
   Performance mode and "reduce motion" switch it off. Pages are fetched ahead when you hover or press a link. */
const hasVT = "onpagereveal" in window && "CSSViewTransitionRule" in window && window.top === window;
const vtOn = () => document.documentElement.classList.add("vt"), vtOff = () => document.documentElement.classList.remove("vt");
addEventListener("pageswap", e => {
  if (!e.viewTransition) return;
  if (isLite()) { e.viewTransition.skipTransition(); return; }
  vtOn(); e.viewTransition.finished.finally(vtOff);
});
addEventListener("pagereveal", e => {
  if (!e.viewTransition) return;
  if (isLite()) { e.viewTransition.skipTransition(); return; }
  vtOn(); e.viewTransition.finished.finally(vtOff);   /* the view transition does the fade, so the page's own fade-in is skipped */
});
const internal = a => a && a.href && !a.target && !a.hasAttribute("download") && a.origin === location.origin && /\.html$/.test(a.pathname) && a.pathname !== location.pathname;
const fetched = new Set();
const prefetch = e => {
  const a = e.target.closest && e.target.closest("a"); if (!internal(a) || fetched.has(a.pathname)) return;
  fetched.add(a.pathname);
  const l = document.createElement("link"); l.rel = "prefetch"; l.href = a.pathname.split("/").pop(); document.head.appendChild(l);
};
document.addEventListener("pointerover", prefetch);
document.addEventListener("touchstart", prefetch, {passive: true});
/* no waiting before the page changes: the fade-out runs while the next page loads, and the old page stays on screen
   (dimmed, never blank) until the new one is ready to show */
document.addEventListener("click", e => {
  const a = e.target.closest("a");
  if (hasVT || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !internal(a)) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || isLite()) return;
  document.body.classList.add("leaving");
});
addEventListener("pageshow", () => { document.body.classList.remove("leaving"); vtOff(); });
/* card pictures are fetched ahead of time so Versions opens with them showing (not in Performance mode or with Data Saver on) */
if (!isLite()) (window.requestIdleCallback || setTimeout)(() => list.forEach(v => { if (v.image) new Image().src = v.image; }));

/* ---------- Performance mode ----------
   "featherapp.perf" (this device only, not synced): auto (default), on or off. The snippet at the top of every page
   adds html.lite before anything draws: always when on; when auto, on devices with 4 GB of memory or less, 2 CPU cores
   or less, Data Saver on, or when this check found the launcher running slowly here before ("featherapp.slow"). */
function isLite(){ return document.documentElement.classList.contains("lite"); }
function perfPref(){ const p = store.get("featherapp.perf"); return p === "on" || p === "off" ? p : "auto"; }
function applyPerf(){
  const p = perfPref(), n = navigator;
  const low = !!(n.deviceMemory && n.deviceMemory <= 4 || n.hardwareConcurrency && n.hardwareConcurrency <= 2 || n.connection && n.connection.saveData);
  document.documentElement.classList.toggle("lite", p === "on" || p === "auto" && (low || store.get("featherapp.slow") === "1"));
}
/* auto: a couple of seconds after the page settles, time the frames. If the launcher is drawing under ~30 frames
   a second on two page loads in a row, turn Performance mode on for this device (not on game pages, where the game is what's busy) */
if (perfPref() === "auto" && !isLite() && !/^(play|launch)$/.test(document.body.dataset.page || "")) addEventListener("load", () => setTimeout(() => {
  if (document.hidden) return;
  const gaps = []; let last = 0, hidden = false;
  const onVis = () => { hidden = true; }; document.addEventListener("visibilitychange", onVis, {once: true});
  const tick = t => {
    if (last) gaps.push(t - last); last = t;
    if (gaps.length < 90 && !hidden) requestAnimationFrame(tick);
    else if (!hidden && gaps.length >= 60){
      gaps.sort((a, b) => a - b);
      /* two slow checks in a row (on different page loads) before switching, so one busy moment doesn't count */
      const slow = gaps[gaps.length >> 1] > 33, n = slow ? (+store.get("featherapp.slowcount") || 0) + 1 : 0;
      store.set("featherapp.slowcount", n);
      if (n >= 2){ store.set("featherapp.slow", "1"); applyPerf(); toast("Performance mode is on to keep things smooth. Change it in Settings."); }
    }
  };
  requestAnimationFrame(tick);
}, 1500));

/* star buttons: pin or unpin, then update every star for the same thing on the page */
document.addEventListener("click", e => {
  const t = e.target.closest("[data-fav]"); if (!t) return;
  e.preventDefault(); e.stopPropagation();
  let it; try { it = JSON.parse(t.dataset.fav); } catch (err) { return; }
  const on = favs.toggle(it), key = itemKey(it), nm = it.k === "s" ? it.name : (byId(it.id) || {}).name || "";
  $$("[data-fav]").forEach(b => { try { if (itemKey(JSON.parse(b.dataset.fav)) !== key) return; } catch (err) { return; }
    b.setAttribute("aria-pressed", on); b.title = on ? "Pinned to Home" : "Pin to Home";
    b.setAttribute("aria-label", `${on ? "Unpin" : "Pin"} ${nm} ${on ? "from" : "to"} Home`); });
  toast(on ? `${nm} pinned to Home` : `${nm} unpinned`);
}, true);
window.L = {favs, recent, installs, shown, starBtn, itemKey, APP, BGS, applyBgPick, applyTheme, perfPref, applyPerf, isLite, $, $$, esc, slug, vers, verOf, setVer, buildsOf, bName, buildSlug, findBuild, playHref, list, byId, bySlug, state, store, build, paint, setBg, setStatus, launch, toast, renderUser, ICON, groups: window.GROUPS};
renderUser(); setBg(state.home.scene); setStatus(state.home, build(state.home));
/* the page stays hidden until the sidebar, top bar and background exist, then shows on the very next frame
   (no waiting on another file), so the old page goes straight to the new one with no blank frame in between */
document.documentElement.classList.remove("boot");
$("#railOut").addEventListener("click", () => window.EAG_ACCOUNT && window.EAG_ACCOUNT.signOut());
/* Google sign-in + settings sync (does nothing until js/account-config.js is filled in) */
{ const sc = document.createElement("script"); sc.type = "module"; sc.src = "js/account.js?v=16"; document.head.appendChild(sc); }
/* the app: saves the launcher and the games you play so they work offline (sw.js), and the "Install app" button */
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(e => console.warn("[app]", e));
let installPrompt = null;
/* "featherapp.installed" (not "eag.", so it isn't synced to other devices) remembers an install from this browser.
   A browser that offers the install prompt again means the app isn't installed (any more). */
const INST = "featherapp.installed";
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installPrompt = e; try { localStorage.removeItem(INST); } catch (err) {} });
addEventListener("appinstalled", () => { store.set(INST, "1"); installPrompt = null; const b = $("#instApp"); if (b) b.hidden = true; toast("Installed. Open Nesyx Launcher from your apps"); });
if ($("#instApp")) $("#instApp").addEventListener("click", async () => {
  const slow = m => { toast(m); clearTimeout(toast.t); toast.t = setTimeout(() => $("#toast").classList.remove("show"), 7000); };
  if (installPrompt){ const p = installPrompt; installPrompt = null; p.prompt(); const r = await p.userChoice.catch(() => null); if (r && r.outcome !== "accepted") installPrompt = p; return; }
  const ua = navigator.userAgent;
  /* Arc looks like Chrome but adds its own --arc-palette-* colours to the page; Opera and Opera GX say OPR */
  const arc = !!getComputedStyle(document.documentElement).getPropertyValue("--arc-palette-title").trim();
  const cant = "This browser can't install apps. Open the site in Chrome or Edge to install it";
  if (store.get(INST)) slow("Nesyx Launcher is already installed. Open it from your apps");
  else if (/iPhone|iPad|iPod/.test(ua)) slow("Tap the Share button, then Add to Home Screen");
  else if (/Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua)) slow("In Safari, open the File menu and pick Add to Dock");
  else if (arc || /OPR\/|Opera|Firefox|FxiOS/.test(ua)) slow(cant);
  else slow("Use the install icon in the address bar, or the browser menu's Install option. If your browser has neither, open the site in Chrome or Edge");
});
/* search (Ctrl K), What's new and Report a problem: js/extras.js */
{ const sc = document.createElement("script"); sc.src = "js/extras.js?v=11"; document.head.appendChild(sc); }
/* play counter (js/plays.js) */
if (!window.L_countPlay) { const sc = document.createElement("script"); sc.src = "js/plays.js?v=4"; document.head.appendChild(sc); }
/* friends and online status (js/friends.js) */
{ const sc = document.createElement("script"); sc.src = "js/friends.js?v=2"; document.head.appendChild(sc); }
/* skins (js/skins.js): keeps the skin picked on the Skins page in every client's profile */
if (!window.FSkins) { const sc = document.createElement("script"); sc.src = "js/skins.js?v=3"; document.head.appendChild(sc); }
/* game settings (js/gamesettings.js): one set of mouse, video, sound and keybind settings in every client */
if (!window.FGame) { const sc = document.createElement("script"); sc.src = "js/gamesettings.js?v=1"; document.head.appendChild(sc); }
}
