/* ============================================================
   Search everywhere (Ctrl K or the Search button in the top bar), the What's new window,
   and Report a problem. Loaded by launcher.js on every launcher page; styles are in css/extras.css.

   WHAT'S NEW: add an entry at the TOP of NEWS when you ship something players should notice.
   id       any new, unique text (the date works). A player sees the window once for each new id.
   title    short headline
   items    a few one-line changes. Keep them in plain words.
   The window doesn't pop up on someone's very first visit, and never on game pages.

   REPORT A PROBLEM: sends the report, with no account needed, to the Firebase project in
   js/account-config.js, as one document in the "reports" collection (read them in the Firebase console,
   Firestore Database > reports). firestore.rules only lets anyone add a report, never read, change or delete one.
   If that fails (no internet, or the rules aren't published yet) the window offers a pre-filled GitHub
   issue on REPORT_REPO and Copy report instead. Nothing here needs a secret in this repo.
   Any element with data-report="<version id>" (or data-report="" for the launcher itself) opens it.
   ============================================================ */
(function () {
if (window.L_extras || !window.L) return;
window.L_extras = true;
const L = window.L, {$, $$, esc, slug, list, byId, state, store, build, bName, toast, favs, recent} = L;

const NEWS = [
  {id: "2026-12-19-aero", title: "Modpacks and Aero 1.21.1", items: [
    "Official Modpacks is now called Modpacks, with two parts: Official modpacks and Unofficial modpacks.",
    "New unofficial modpack: Aero 1.21.1, Minecraft 1.21.1 with Create Aeronautics airships, Big Cannons and 15 more Create mods.",
    "Aero plays as the username and skin you picked on the Skins page. It's big (105 MB), so use a recent Chrome, Edge or Firefox on a computer."
  ]},
  {id: "2026-12-15-chat", title: "Chat with friends", items: [
    "Chat with your friends on the Friends page. Only people who added each other can chat, and only you two can see it.",
    "Bad words, links, emails and phone numbers are hidden automatically. A red dot on the Friends button means a new message.",
    "Someone being mean? Use the ··· button in a chat to report or block them."
  ]},
  {id: "2026-12-13-26.4", title: "Eaglercraft 26.4", items: [
    "New version: Eaglercraft 26.4, at the top of the Java list on the Versions page. WASM only, so use a recent Chrome, Edge or Firefox.",
    "It starts with your launcher username and Skins page skin, and shares your game settings with the other versions."
  ]},
  {id: "2026-12-13-installations", title: "Installations", items: [
    "New Installations page (the + Installations button on the Versions page): install the versions you want, and they show up on the Versions page.",
    "The Java list now keeps the main versions. 26.1.2, 1.9.4, 1.7.10, 1.6.4 and the other older ones moved to Installations, one click to install again.",
    "New clients will show up on Installations too, so the lists stay tidy."
  ]},
  {id: "2026-12-10-dawn", title: "Dawn 26.2", items: [
    "New client: Dawn 26.2 (unofficial port) by the Chromium Client team. Find it under Ported Clients on the Versions page.",
    "Thanks to the Chromium Client team for letting us host it. Visit them at chromiumclient.com."
  ]},
  {id: "2026-12-10-lunar", title: "Lunar 26.2", items: [
    "New client: Lunar 26.2 (unofficial port) by the Chromium Client team. Find it under Ported Clients on the Versions page.",
    "Thanks to the Chromium Client team for letting us host it. Visit them at chromiumclient.com."
  ]},
  {id: "2026-12-10-oneclient", title: "OneClient 26.2", items: [
    "New client: OneClient 26.2 (unofficial port) by the Chromium Client team, with 69 mods built in. Find it under Ported Clients on the Versions page.",
    "Thanks to the Chromium Client team for letting us host it. Visit them at chromiumclient.com."
  ]},
  {id: "2026-12-09-eaglerforge-1.12.2", title: "EaglerForge 1.12.2", items: [
    "The EaglerForge card now has 1.12.2 too: a Forge modpack with JEI and more. Pick 1.12.2 on the card. WASM only, so use a recent Chrome, Edge or Firefox."
  ]},
  {id: "2026-12-08-older", title: "23 more versions", items: [
    "New versions: 26.1.2, 1.19.4, 1.16.5, 1.15.2, 1.14.4, 1.13.2, 1.9.4, 1.7.10, 1.6.4, 1.4.7, 1.3.2, 1.2.5, 1.2.3, 1.1 and 1.0.",
    "Old-school too: Beta 1.9 to Beta 1.0.2, Alpha 1.0, Classic and Pre-Classic, plus more Indev builds on the Indev card. Cards with several builds let you pick one.",
    "Alpha 1.2.6 now plays right in the launcher, in WASM or JS."
  ]},
  {id: "2026-12-08-1.20.6", title: "1.20.6 and 1.21.11 JS", items: [
    "New version: EaglercraftX 1.20.6, right in the launcher.",
    "1.21.11 now has a JS build too, for browsers where WASM doesn't work. Pick it under Runtime."
  ]},
  {id: "2026-12-08-1.21.11", title: "Eaglercraft 1.21.11", items: [
    "New version: Eaglercraft 1.21.11 (Mounts of Mayhem), right in the launcher.",
    "Find it in All versions under Java. It's WASM only, so use a recent Chrome, Edge or Firefox."
  ]},
  {id: "2026-12-08-modpacks", title: "Eaglercraft Official Modpacks", items: [
    "New Official Modpacks list (pick it in the edition menu on All versions): all seven Eagler Modpacks for 1.6.4.",
    "Ultimate, Explore, Tech, Magic, Sky Factory, Lite and Vanilla+, each in WASM and JS.",
    "The old single Modpacks card in Modded is gone, since every pack is on the new page.",
    "New Update log button in the sidebar: see this list of updates any time."
  ]},
  {id: "2026-12-07-worlds", title: "Cloud world backups", items: [
    "New Worlds page: back up your singleplayer worlds to your Google Drive in one click.",
    "Restore them on any computer or Chromebook, or after clearing your browser.",
    "Works with every version that runs inside FeatherLauncher. Sign in with Google to use it."
  ]},
  {id: "2026-12-07-skins", title: "Skins", items: [
    "New Skins page: upload a skin, pick a starter skin like Steve or Alex, or copy a Minecraft player's skin.",
    "Your skin goes into every client that supports skins, so you only set it once.",
    "Signed in? Your skin follows you to your other devices."
  ]},
  {id: "2026-12-07", title: "Pins, search and Report a problem", items: [
    "Pin your favourite versions and servers to Home with the star, and pick up where you left off under Recently played.",
    "Search everything: press Ctrl K (or the Search button at the top) to find versions, clients, servers and mods.",
    "Report a problem: something broken? Tell us from a client's page or while you play.",
    "This What's new window, so you never miss an update."
  ]},
  {id: "2026-12-07-perf", title: "Performance mode and Bedrock", items: [
    "Performance mode keeps the launcher smooth on Chromebooks and older laptops. It turns on by itself when needed, or pick it in Settings.",
    "Eaglercraft Bedrock is now hosted right in the launcher."
  ]},
  {id: "2026-12-06", title: "Discover, the app and the OLED theme", items: [
    "Discover: mods from Hylex and Eaglerinth, texture packs, and the top servers in one place.",
    "Join a server with any client that can join it, grouped by Minecraft version.",
    "Install FeatherLauncher as an app. Versions you've played work offline.",
    "OLED theme in Settings: pure black with a mint accent.",
    "Play stats show which clients get played the most."
  ]}
];
const REPORT_REPO = "eaglercraftlaunchers/featherlauncher";
const page = document.body.dataset.page || "";
const close = d => d.close ? d.close() : d.removeAttribute("open");
const open = d => { if (!d.open) d.showModal ? d.showModal() : d.setAttribute("open", ""); };
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/></svg>';
const nice = v => v.title.replace(/^BETA/, "Beta").replace(/^ALPHA/, "Alpha").replace(/^INDEV$/, "Indev");
const EDN = Object.fromEntries((window.EDITIONS || []).map(e => [e.id, e.name]));

document.body.insertAdjacentHTML("beforeend", `
  <dialog class="xdlg srch" id="srch" aria-label="Search">
    <div class="srbar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
      <input id="srq" type="search" placeholder="Search versions, clients, servers and mods..." autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="srres" aria-autocomplete="list">
      <kbd>Esc</kbd></div>
    <div class="srres" id="srres" role="listbox" aria-label="Results"></div>
    <p class="srfoot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span id="srnote"></span></p>
  </dialog>
  <dialog class="xdlg news" id="news" aria-labelledby="newsT">
    <div class="xhead"><span class="xkick">What's new</span><h2 id="newsT"></h2><button class="xclose" type="button" data-xclose aria-label="Close">×</button></div>
    <div class="nbody" id="newsBody"></div>
    <div class="xacts"><button class="sjoin" type="button" data-xclose>Got it</button></div>
  </dialog>
  <dialog class="xdlg rep" id="rep" aria-labelledby="repT">
    <form method="dialog" id="repForm" novalidate>
      <div class="xhead"><span class="xkick">Report a problem</span><h2 id="repT">What's not working?</h2><button class="xclose" type="button" data-xclose aria-label="Close">×</button></div>
      <label class="xfield"><span>Client or version</span><div class="dselect"><select id="repV"></select></div></label>
      <div class="xfield"><span id="repKl">What happened?</span><div class="rkinds" role="radiogroup" aria-labelledby="repKl" id="repK"></div></div>
      <label class="xfield"><span>Tell us what happened</span><textarea id="repD" rows="3" maxlength="1200" required aria-describedby="repDw repDh" placeholder="What were you doing, and what did you see? Error messages help a lot."></textarea><small class="rwarn" id="repDw">Please be specific and explain your problem properly, or we will not take action on it.</small><small class="rhint" id="repDh" aria-live="polite"></small></label>
      <p class="rinfo" id="repInfo"></p>
      <div class="xacts"><button class="sdet" type="button" id="repCopy">Copy report</button><button class="sjoin" type="submit" id="repSend">Send report</button></div>
      <p class="rnote" id="repNote">No account needed. Reports go straight to the FeatherLauncher team.</p>
    </form>
  </dialog>`);
document.addEventListener("click", e => {
  const x = e.target.closest("[data-xclose]"); if (x) close(x.closest("dialog"));
  const d = e.target.tagName === "DIALOG" && e.target.classList.contains("xdlg") ? e.target : null;
  if (d){ const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(d); }
});

/* ---------------- search everywhere ---------------- */
let servers = null, mods = null, loading = null;
function loadData(){
  if (loading) return loading;
  const j = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
  loading = Promise.all([j("data/servers.json"), j("data/hylex-mods.json")]).then(([s, m]) => {
    const seen = new Set();
    servers = [...(window.SERVERS || []).map(x => ({name: x.name, address: x.address, desc: x.desc || "", tags: [], icon: x.icon || ""})), ...((s && s.servers) || [])]
      .filter(x => x && x.name && !seen.has(x.name.toLowerCase()) && seen.add(x.name.toLowerCase()));
    mods = (m && m.mods) || [];
    if (srch.open) run();
  });
  return loading;
}
const PAGES = [
  {t: "Home", s: "Play Now, pinned and recently played", h: "index.html", k: "start main"},
  {t: "All versions", s: "Every version and client", h: "versions.html", k: "clients list"},
  {t: "Installations", s: "Install more versions and clients", h: "installations.html", k: "install add older versions catalog"},
  {t: "Mods", s: "Discover · Hylex and Eaglerinth", h: "discover.html#mods", k: "discover addons"},
  {t: "Texture packs", s: "Discover · resource packs from Modrinth", h: "discover.html#texture-packs", k: "discover resource packs textures"},
  {t: "Servers", s: "Discover · top Eaglercraft servers", h: "discover.html#servers", k: "discover multiplayer join"},
  {t: "Settings", s: "Profile, player name, theme, background, Performance mode", h: "settings.html#profile", k: "options profile name avatar picture theme oled background performance lite sign in google account"},
  {t: "Skins", s: "Pick one skin for every client", h: "skins.html", k: "skin profile character steve alex upload cape"},
  {t: "World backups", s: "Back up singleplayer worlds to Google Drive", h: "worlds.html", k: "worlds world backup restore save saves singleplayer cloud drive export import"},
  {t: "Play stats", s: "Which clients get played most", h: "stats.html", k: "statistics popular counter"},
  {t: "About and help", s: "Blank screens, offline play, where worlds are saved", h: "about.html", k: "help faq wasm js offline worlds"},
  {t: "What's new", s: "Latest changes to FeatherLauncher", act: "news", k: "changelog updates news"},
  {t: "Report a problem", s: "Tell us when something's broken", act: "report", k: "bug broken feedback issue help contact"}
];
const norm = x => String(x || "").toLowerCase().replace(/['’]/g, "");
/* every word typed has to match somewhere; a match at the start of the name scores highest */
function score(q, name, more){
  const n = norm(name), m = norm(more), words = q.split(/\s+/).filter(Boolean);
  let sc = 0;
  for (const w of words){
    if (n.startsWith(w)) sc += 6; else if (new RegExp("(^|[^a-z0-9])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(n)) sc += 4;
    else if (n.includes(w)) sc += 3; else if (m.includes(w)) sc += 1; else return 0;
  }
  return sc + (n === q ? 10 : 0);
}
let rows = [], sel = 0;
const srch = $("#srch"), srq = $("#srq");
function thumb(r){
  if (r.v) return r.v.image ? `<img src="${esc(r.v.image)}" alt="" loading="lazy">` : `<span>${esc(nice(r.v).charAt(0))}</span>`;
  if (r.icon) return `<img src="${esc(r.icon)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:${esc(JSON.stringify(r.t.charAt(0)))}}))">`;
  return `<span>${r.glyph || esc(r.t.charAt(0))}</span>`;
}
const vRow = (v, sub) => ({g: "Versions and clients", t: v.name, s: sub || [EDN[v.edition || "java"] || "Java", v.catalog && !L.installs.has(v.id) ? "on Installations" : "", v.builds.length > 1 ? v.builds.length + " builds" : ""].filter(Boolean).join(" · "), h: "client.html#" + slug(v.id), v, fav: {k: "v", id: v.id}});
const sRow = (sv, sub) => ({g: "Servers", t: sv.name, s: sub || [sv.players != null ? sv.players.toLocaleString() + " online" : "", (sv.tags || []).slice(0, 2).join(", ")].filter(Boolean).join(" · ") || "Server", h: "discover.html?q=" + encodeURIComponent(sv.name) + "#servers", icon: sv.icon, fav: sv.address ? {k: "s", name: sv.name, address: sv.address, icon: sv.icon || ""} : null});
function run(){
  const q = norm(srq.value).trim();
  rows = [];
  if (!q){
    const f = favs.all(), r = recent.all().filter(x => !f.some(y => L.itemKey(y) === L.itemKey(x)));
    f.slice(0, 6).forEach(x => rows.push(Object.assign(x.k === "v" ? vRow(byId(x.id)) : sRow(x, "Server"), {g: "Pinned"})));
    r.slice(0, 4).forEach(x => rows.push(Object.assign(x.k === "v" ? vRow(byId(x.id)) : sRow(x, "Server"), {g: "Recently played"})));
    PAGES.forEach(p => rows.push(Object.assign({g: "Go to", glyph: "→"}, p)));
  } else {
    const add = (g, items, n) => items.filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, n).forEach(x => rows.push(Object.assign(x.row, {g})));
    add("Versions and clients", list.map(v => ({sc: Math.max(score(q, v.name, v.title + " " + v.desc + " " + (v.edition || "java") + " " + (v.credit || "") + " " + v.builds.map(b => [b.ver, b.label].join(" ")).join(" ")), score(q, nice(v), "")), row: vRow(v)})), 8);
    if (servers) add("Servers", servers.map(sv => ({sc: score(q, sv.name, sv.desc + " " + sv.address + " " + (sv.tags || []).join(" ")), row: sRow(sv)})), 6);
    if (mods) add("Mods", mods.map(m => ({sc: score(q, m.name, [m.author, m.description, m.category].join(" ")), row: {t: m.name, s: ["Mod", m.author ? "by " + m.author : "", m.category].filter(Boolean).join(" · "), h: "discover.html?q=" + encodeURIComponent(m.name) + "#mods", icon: m.image}})), 6);
    add("Go to", PAGES.map(p => ({sc: score(q, p.t, p.s + " " + p.k), row: Object.assign({glyph: "→"}, p)})), 4);
  }
  sel = 0;
  let g = null, html = "";
  rows.forEach((r, i) => {
    if (r.g !== g){ g = r.g; html += `<p class="srg">${esc(g)}</p>`; }
    html += `<div class="sritem" role="option" id="sro${i}" data-i="${i}" aria-selected="${i === sel}">
      <a class="srmain" href="${esc(r.h || "#")}" data-i="${i}" tabindex="-1"><span class="srthumb${r.v ? " ver" : ""}">${thumb(r)}</span><span class="srtxt"><b>${esc(r.t)}</b><small>${esc(r.s || "")}</small></span></a>
      ${r.fav ? L.starBtn(r.fav) : ""}
      ${r.v ? `<a class="srplay" href="${esc(L.playHref(r.v, build(r.v)))}" target="_blank" rel="noopener" data-play="${i}" tabindex="-1" aria-label="Play ${esc(r.t)}"><svg viewBox="0 0 12 12" fill="currentColor"><path d="M3 1.5 10 6 3 10.5z"/></svg></a>` : ""}
    </div>`;
  });
  if (!rows.length) html = `<p class="srnone">Nothing found for “${esc(srq.value.trim())}”. Try a version number like 1.8, a client name or a server.</p>`;
  $("#srres").innerHTML = html;
  $("#srnote").textContent = q && !servers ? "Loading servers and mods..." : "";
  mark();
}
function mark(){
  $$("#srres .sritem").forEach(el => el.setAttribute("aria-selected", +el.dataset.i === sel));
  const el = $("#sro" + sel); if (el){ el.scrollIntoView({block: "nearest"}); srq.setAttribute("aria-activedescendant", el.id); }
}
/* open result i: from the keyboard (no event), or from a click on its link (the link itself goes there) */
function go(i, e){
  const r = rows[i]; if (!r) return;
  if (r.act){ if (e) e.preventDefault(); close(srch); if (r.act === "news") showNews(); else openReport(""); return; }
  close(srch);
  if (!e) location.href = r.h;
}
function openSearch(){ open(srch); srq.value = ""; run(); srq.focus(); loadData(); }
window.L_search = openSearch;
const sb = $("#searchBtn"); if (sb) sb.addEventListener("click", openSearch);
const rs = $("#railSearch"); if (rs) rs.addEventListener("click", openSearch);
srq.addEventListener("input", run);
srq.addEventListener("keydown", e => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); if (rows.length){ sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length; mark(); } }
  else if (e.key === "Enter"){ e.preventDefault(); const r = rows[sel]; if (!r) return;
    if (r.v && (e.ctrlKey || e.metaKey)){ const p = $(`[data-play="${sel}"]`); if (p) p.click(); return; } go(sel); }
});
$("#srres").addEventListener("click", e => {
  const p = e.target.closest("[data-play]");
  if (p){ const r = rows[+p.dataset.play]; L.launch(r.v, build(r.v), e); close(srch); return; }
  const a = e.target.closest(".srmain"); if (a) go(+a.dataset.i, e);
});
$("#srres").addEventListener("pointermove", e => { const it = e.target.closest(".sritem"); if (it && +it.dataset.i !== sel){ sel = +it.dataset.i; mark(); } });
document.addEventListener("keydown", e => {
  if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey) && !e.altKey){ e.preventDefault(); srch.open ? close(srch) : openSearch(); return; }
  if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !srch.open){
    const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (!typing && !document.querySelector("dialog[open]")){ e.preventDefault(); openSearch(); }
  }
});
/* Mac keyboards say ⌘ instead of Ctrl */
if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)){ const k = sb && sb.querySelector("kbd"); if (k) k.textContent = "⌘ K"; }

/* ---------------- what's new ---------------- */
const news = $("#news");
function showNews(){
  const [n, ...old] = NEWS;
  $("#newsT").textContent = n.title;
  $("#newsBody").innerHTML = `<ul class="nlist">${n.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>` +
    (old.length ? `<details class="nold"><summary>Earlier updates</summary>${old.map(o => `<h3>${esc(o.title)}</h3><ul class="nlist">${o.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`).join("")}</details>` : "");
  open(news); store.set("eag.news", n.id);
  news.querySelector(".sjoin").focus();
}
window.L_news = showNews;
{
  const seen = store.get("eag.news");
  /* someone brand new has nothing to catch up on: remember the latest update without showing it */
  if (!seen && window.L_fresh) store.set("eag.news", NEWS[0].id);
  else if (seen !== NEWS[0].id && !/^(play|launch)$/.test(page)) setTimeout(() => { if (!document.querySelector("dialog[open]") && !$("#player.open")) showNews(); }, 1200);
}

/* ---------------- report a problem ---------------- */
const rep = $("#rep");
const KINDS = ["Won't load or stuck loading", "Black or blank screen", "Can't join a server", "Crashes or freezes", "Laggy or slow", "Something else"];
$("#repK").innerHTML = KINDS.map((k, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-k="${i}">${esc(k)}</button>`).join("");
$("#repK").addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (b) $$("#repK [data-k]").forEach(x => x.setAttribute("aria-checked", x === b)); });
$("#repV").innerHTML = `<option value="">The launcher itself (pages, buttons, sign-in)</option>` + list.map(v => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join("");
function device(){
  const ua = navigator.userAgent;
  const br = (/Edg\/([\d]+)/.exec(ua) && "Edge " + RegExp.$1) || (/OPR\/([\d]+)/.exec(ua) && "Opera " + RegExp.$1) || (/Firefox\/([\d]+)/.exec(ua) && "Firefox " + RegExp.$1)
    || (/Chrome\/([\d]+)/.exec(ua) && "Chrome " + RegExp.$1) || (/Version\/([\d.]+).*Safari/.exec(ua) && "Safari " + RegExp.$1) || "Unknown browser";
  const os = /CrOS/.test(ua) ? "ChromeOS" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Unknown OS";
  return {br, os, mem: navigator.deviceMemory ? navigator.deviceMemory + " GB" : "", cores: navigator.hardwareConcurrency || "", wasm: typeof WebAssembly === "object"};
}
/* a written description is required: picking a category alone isn't enough to find the problem */
const MIN_D = 15;
function dHint(show){
  const n = $("#repD").value.trim().length, ok = n >= MIN_D, h = $("#repDh");
  h.textContent = ok ? "" : n ? `A little more, please (${MIN_D - n} more character${MIN_D - n === 1 ? "" : "s"})` : `Describe the problem in your own words (at least ${MIN_D} characters)`;
  h.classList.toggle("bad", !ok && show); $("#repD").setAttribute("aria-invalid", !ok && show);
  return ok;
}
function needDesc(){ if (dHint(true)) return false; $("#repD").focus(); toast("Please tell us what happened first"); return true; }
$("#repD").addEventListener("input", () => dHint($("#repDh").classList.contains("bad")));
function report(){
  const v = byId($("#repV").value), b = v && build(v), d = device();
  const kind = ($("#repK [aria-checked=true]") || {}).textContent || KINDS[0];
  const what = v ? v.name + (b && bName(b) ? " (" + bName(b) + ")" : "") : "The launcher";
  const lines = [
    `**What's broken:** ${what}`, `**What happened:** ${kind}`, "",
    $("#repD").value.trim(), "",
    "---", `- Browser: ${d.br} on ${d.os}${d.mem ? `, ${d.mem} memory` : ""}${d.cores ? `, ${d.cores} cores` : ""}`,
    `- WebAssembly: ${d.wasm ? "yes" : "no"} · Opens in: ${state.mode === "page" ? "this window" : "new tab"} · Performance mode: ${L.isLite() ? "on" : "off"}${L.APP ? " · Installed app" : ""}`,
    `- Site: ${location.host || "local file"} · Page: ${page || "?"}`];
  /* how the last start of this version went (js/gameload.js): where it stopped and its last error */
  const g = v && window.L_gameLog && L_gameLog();
  if (g && g.vid === v.id){
    const used = lines.slice(6).join("\n").length, room = 590 - used;
    const last = g.lines[g.lines.length - 1] || "nothing logged";
    const how = (g.crashed ? "crashed · " : "") + (g.started ? "reached the game" : g.played ? "player had clicked in the game" : g.stalled ? "stuck after: " + last : g.err && g.err === last ? "" : "last line: " + last);
    /* the first error is usually the cause; the last one is often only the crash it led to */
    const t = `- Game (${g.sub || g.id}): ` + [how, g.err1 && g.err1 !== g.err ? "First error: " + g.err1 : "", g.err ? "Error: " + g.err : ""].filter(Boolean).join(" · ");
    if (room > 40) lines.push(t.length > room ? t.slice(0, room - 1) + "…" : t);
  }
  return {title: `${what}: ${kind}`, body: lines.join("\n"), v: v ? v.id : "launcher", b: b ? bName(b) : "", kind, what,
    text: $("#repD").value.trim(), info: lines.slice(6).join("\n").replace(/^- /gm, "")};
}
function refreshInfo(){ const d = device(); $("#repInfo").textContent = `We'll add your browser (${d.br} on ${d.os}) and launcher settings, so we can find the problem faster. Nothing else about you is included.`; }
function openReport(id){
  const v = byId(id === undefined || id === null ? state.last : id);
  $("#repV").value = v ? v.id : "";
  $$("#repK [data-k]").forEach((x, i) => x.setAttribute("aria-checked", i === 0));
  $("#repD").value = ""; dHint(false); refreshInfo(); failed(false); open(rep);
}
window.L_report = openReport;
document.addEventListener("click", e => { const t = e.target.closest("[data-report]"); if (t){ e.preventDefault(); openReport(t.dataset.report); } });
/* the Firestore write: one new reports/<random id> document, refused if that id is somehow taken */
const cfgUrl = new URL("account-config.js?v=13", document.currentScript ? document.currentScript.src : location.href).href;
async function sendReport(r){
  const {default: cfg} = await import(cfgUrl);
  if (!cfg || !cfg.projectId) throw new Error("no firebase");
  const db = `projects/${cfg.projectId}/databases/(default)/documents`, id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const str = (x, n) => ({stringValue: String(x || "").slice(0, n)});
  const res = await fetch(`https://firestore.googleapis.com/v1/${db}:commit?key=${encodeURIComponent(cfg.apiKey)}`, {
    method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify({writes: [{
      update: {name: `${db}/reports/${id}`, fields: {v: str(r.v, 40), b: str(r.b, 40), kind: str(r.kind, 60), text: str(r.text, 1200), info: str(r.info, 600)}},
      currentDocument: {exists: false},
      updateTransforms: [{fieldPath: "t", setToServerValue: "REQUEST_TIME"}]
    }]})
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
}
const githubUrl = r => `https://github.com/${REPORT_REPO}/issues/new?labels=bug&title=${encodeURIComponent(r.title)}&body=${encodeURIComponent(r.body)}`;
function failed(on){
  $("#repSend").textContent = on ? "Report on GitHub" : "Send report"; $("#repSend").dataset.gh = on ? "1" : "";
  $("#repNote").textContent = on ? "Couldn't send it right now. You can report it on GitHub instead (needs a free account), or press Copy report and send it to us another way."
    : "No account needed. Reports go straight to the FeatherLauncher team.";
  $("#repNote").classList.toggle("bad", on);
}
$("#repForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (needDesc()) return;
  const r = report(), btn = $("#repSend");
  if (btn.dataset.gh){ window.open(githubUrl(r), "_blank", "noopener"); close(rep); toast("Thanks! Press Submit on GitHub to send it"); return; }
  /* one report a minute from this browser */
  const last = +store.get("featherapp.lastreport") || 0;
  if (Date.now() - last < 60000){ toast("You just sent a report. Wait a minute before sending another"); return; }
  btn.disabled = true; btn.textContent = "Sending...";
  try { await sendReport(r); store.set("featherapp.lastreport", Date.now()); close(rep); toast("Thanks! Your report was sent"); }
  catch (err) { console.warn("[report]", err); failed(true); }
  finally { btn.disabled = false; if (!btn.dataset.gh) btn.textContent = "Send report"; }
});
$("#repCopy").addEventListener("click", () => {
  if (needDesc()) return;
  const r = report(), t = r.title + "\n\n" + r.body;
  Promise.resolve().then(() => navigator.clipboard.writeText(t)).then(() => toast("Report copied"), () => toast("Couldn't copy. Select the text and copy it yourself"));
});
})();
