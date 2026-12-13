/* The Servers list with Join: used by the Servers tab on discover.html (servers.html now forwards there). Needs the markup
   with ids q, tag, snote, sgrid, pager, prev, next, pgInfo, refresh and the jdlg dialog. */
{
const {$, $$, esc, list, byId, state, store, build, renderUser, toast} = window.L;
let servers = [], page = 0, pages = null, busy = false;
/* full = every saved server (all pages). When it's there, search, tags and pages all work on the whole list. */
let full = null;
const PER = 10;

/* which launcher version Join uses; remembered between visits */
/* Join opens a small window asking which client to join with. The game opens through play.html?join=... or
   launch.html?join=..., which hand the address to the game as ?joinServer= (see scripts/add-join-support.py).
   The address is copied as well, in case a server needs it typed in. */
const {playHref, buildSlug} = window.L;
/* Every hosted client that can join a server is offered (its page reads ?joinServer=, see CLIENT_JOIN in
   js/client-sizes.js), grouped by Minecraft version. Versions before 1.8 (1.5.2, Betas, Alpha, Indev) can't join
   today's Eaglercraft servers, and Chromium's own Launcher has its own server list, so they aren't offered. */
const JOINABLE = new Set(window.CLIENT_JOIN || []);
const fam = ver => { const m = String(ver || "").match(/(\d+)\.(\d+)/); if (!m) return null;
  const a = +m[1], b = +m[2]; return a === 1 ? {id: "1." + b + ".x", rank: 1000 + b, re: new RegExp("\\b1\\." + b + "\\b")} : {id: a + ".x", rank: a * 10000, re: new RegExp("\\b" + a + "\\.(" + b + "|x)\\b", "i")}; };
const named = (sv, f) => f.re.test(sv.desc + " " + sv.name);
function joinOptions(sv){
  const groups = new Map();
  list.forEach((v, order) => {
    if (!L.shown(v)) return; /* not added from the Installations page */
    const seen = new Set();
    /* one entry per client and version; the runtime picked in the launcher (WASM or JS) wins */
    for (const b of [...v.builds].sort((x, y) => (y.label === state.pref) - (x.label === state.pref))){
      const f = fam(b.ver || v.id);
      if (!b.local || !JOINABLE.has(b.local) || !f || f.rank < 1008) continue;
      const key = v.id + "|" + (b.ver || "");
      if (seen.has(key)) continue; seen.add(key);
      if (!groups.has(f.id)) groups.set(f.id, {f, items: []});
      groups.get(f.id).items.push({v, b, key, order, vanilla: (v.edition || "java") === "java"});
    }
  });
  const gs = [...groups.values()];
  gs.forEach(g => { g.named = named(sv, g.f); g.items.sort((x, y) => (y.vanilla - x.vanilla) || x.order - y.order); });
  return gs.sort((x, y) => (y.named - x.named) || y.f.rank - x.f.rank);
}
let joining = null, joinOpts = [];
function openJoin(sv){
  joining = sv;
  const last = store.get("eag.joinver");
  $("#jTitle").textContent = sv.name; $("#jAddr").textContent = sv.address;
  const gs = joinOptions(sv); joinOpts = gs.flatMap(g => g.items);
  $("#jList").innerHTML = gs.map(g => `<p class="jfam">${esc(g.f.id)}${g.named ? ` <span class="jok">Listed by ${esc(sv.name)}</span>` : ""}</p>` + g.items.map(o => {
    const label = o.b.ver && o.b.ver !== o.v.id ? o.b.ver : "";
    return `<button type="button" class="jver${o.key === last ? " on" : ""}" data-jv="${esc(o.key)}">
      <b>${esc(o.v.name)}${label ? ` <em>${esc(label)}</em>` : ""}</b><small>${o.vanilla ? "Vanilla" : esc((window.EDITIONS || []).find(e => e.id === o.v.edition)?.name || "Modded") + " client"} · Hosted on FeatherLauncher</small></button>`;
  }).join("")).join("");
  const d = $("#jdlg"); d.showModal ? d.showModal() : d.setAttribute("open", "");
  ($(".jver.on") || $(".jver")).focus();
}
function joinWith(o){
  const sv = joining, v = o.v, b = o.b;
  store.set("eag.joinver", o.key); state.last = v.id; store.set("eag.last", v.id); renderUser();
  L.recent.add({k: "s", name: sv.name, address: sv.address, icon: sv.icon || "", via: o.key});
  $("#jdlg").close ? $("#jdlg").close() : $("#jdlg").removeAttribute("open");
  /* copy the address too, in case the game doesn't pick up joinServer */
  const copied = navigator.clipboard ? navigator.clipboard.writeText(sv.address).then(() => true, () => false) : Promise.resolve(false);
  /* hosted games open inside the launcher only when "This window" is picked; otherwise on their own in a new tab */
  const q = "?join=" + encodeURIComponent(sv.address) + "#" + buildSlug(v, b);
  if (state.mode === "page") location.href = "play.html" + q;
  else window.open("launch.html" + q, "_blank", "noopener");
  copied.then(ok => toast(`Joining ${sv.name}...` + (ok ? " (address copied too)" : "")));
}
$("#jCopy").addEventListener("click", () => navigator.clipboard && navigator.clipboard.writeText(joining.address).then(() => toast("Address copied"), () => toast(joining.address)));
$("#jList").addEventListener("click", e => { const t = e.target.closest("[data-jv]"); if (t) joinWith(joinOpts.find(o => o.key === t.dataset.jv)); });
$("#jdlg").addEventListener("click", e => { if (e.target === $("#jdlg")) $("#jdlg").close(); });

const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : new Date(t).toLocaleDateString(); };
const COLORS = ["#e9b35f","#3fb6c9","#7b5cf0","#e5484d","#6fbf4a","#f08a5c","#d36bd8"];

function render(){
  const q = $("#q").value.trim().toLowerCase(), tag = $("#tag").value;
  const shown = servers.filter(s => (!q || (s.name + " " + s.desc + " " + s.address + " " + s.tags.join(" ")).toLowerCase().includes(q)) && (!tag || s.tags.includes(tag)));
  $("#sgrid").innerHTML = shown.length ? shown.map(s => {
    const i = servers.indexOf(s);
    const ico = s.icon ? `<img src="${esc(s.icon)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:${esc(JSON.stringify(s.name.charAt(0)))},style:'background:${COLORS[i % COLORS.length]}'}))">`
                       : `<span style="background:${COLORS[i % COLORS.length]}">${esc(s.name.charAt(0))}</span>`;
    const count = s.online === false ? `<span class="schip soff">Offline</span>` : s.players != null ? `<span class="schip" data-count>${s.players.toLocaleString()} online</span>` : "";
    return `<article class="scard">
      <div class="shead"><span class="srank">#${s.rank || (page - 1) * 10 + i + 1}</span><span class="sicon">${ico}</span>
        <div class="sinfo"><h3>${esc(s.name)}</h3>${s.desc ? `<p>${esc(s.desc)}</p>` : ""}
          <div class="schips">${count}${s.tags.slice(0, 2).map(t => `<span class="schip">${esc(t)}</span>`).join("")}</div></div></div>
      <div class="sacts">${s.address ? `<button class="sjoin" type="button" data-join="${i}"><svg viewBox="0 0 12 12" fill="currentColor"><path d="M2 1 11 6 2 11z"/></svg>JOIN</button>` : `<span class="sjoin off" title="No address listed">JOIN</span>`}
        <button class="sdet" type="button" data-det="${i}" aria-expanded="false">Details</button>${s.address ? L.starBtn({k: "s", name: s.name, address: s.address, icon: s.icon || ""}) : ""}</div>
      <div class="sdetail" id="sd${i}" hidden>
        <div><small>Address</small>${s.address ? `<code>${esc(s.address)}</code>` : "Not listed"}</div>
        ${s.tags.length ? `<div><small>Tags</small>${esc(s.tags.join(", "))}</div>` : ""}
        <div class="sacts">${s.address ? `<button class="sdet" type="button" data-copy="${esc(s.address)}">Copy address</button>` : ""}<a class="sdet slink" href="${esc(s.url)}" target="_blank" rel="noopener">Vote / page</a></div>
      </div>
    </article>`;
  }).join("") : `<p class="snote">No servers match that.</p>`;
}

function fillTags(){
  const cur = $("#tag").value, all = [...new Set((full || servers).flatMap(s => s.tags))].sort();
  $("#tag").innerHTML = `<option value="">All tags</option>` + all.map(t => `<option${t === cur ? " selected" : ""}>${esc(t)}</option>`).join("");
}

async function go(n, reset){
  if (busy) return; busy = true;
  if (reset){ try { Object.keys(sessionStorage).filter(k => k.startsWith("tes.")).forEach(k => sessionStorage.removeItem(k)); } catch (e) {} }
  $("#snote").textContent = "Loading servers from TopEaglerServers...";
  $("#prev").disabled = $("#next").disabled = true;
  try {
    const a = await TES.all(reset);
    if (a && a.servers.length){
      full = a.servers;
      const old = Date.now() - a.at > 10 * 60000;
      $("#snote").textContent = `From TopEaglerServers, updated ${ago(a.at)}.` + (old || reset ? " Getting the latest numbers..." : "");
      busy = false; fillTags(); view(n);
      /* the saved copy can be hours old (GitHub runs the update when it has time), so swap in a live one */
      if (old || reset) TES.live(reset).then(l => {
        if (l){ full = l.servers; fillTags(); view(page); }
        $("#snote").textContent = l ? `Live from TopEaglerServers, updated ${ago(l.at)}.` : `From TopEaglerServers, updated ${ago(a.at)}. Couldn't get newer numbers right now; press Refresh to try again.`;
      });
      return;
    }
    full = null;
    const r = await TES.load(n, reset);
    servers = r.servers; page = n; pages = r.pages || null;
    $("#snote").textContent = r.via === "data"
      ? `From TopEaglerServers, updated ${ago(r.at)}.`
      : r.live
      ? `Live from TopEaglerServers${r.via && r.via !== "direct" ? " (through " + r.via + ")" : ""}, updated ${ago(r.at)}.`
      : `Couldn't reach TopEaglerServers right now, so this is a saved copy from ${new Date(r.at).toLocaleDateString()}. Player counts may be out of date. Press Refresh to try again.`;
  } catch (e) {
    toast("Couldn't load that page. Try again in a moment.");
  }
  busy = false; fillTags(); render(); pager();
}
function pager(){
  $("#pager").hidden = !pages || pages < 2;
  $("#pgInfo").textContent = `Page ${page} of ${pages || 1}`;
  $("#prev").disabled = page <= 1;
  $("#next").disabled = !pages || page >= pages;
}
/* show page n of the whole list after search and tag filtering */
function view(n){
  const q = $("#q").value.trim().toLowerCase(), tag = $("#tag").value;
  const hits = full.filter(s => (!q || (s.name + " " + s.desc + " " + s.address + " " + s.tags.join(" ")).toLowerCase().includes(q)) && (!tag || s.tags.includes(tag)));
  pages = Math.max(1, Math.ceil(hits.length / PER)); page = Math.min(Math.max(1, n), pages);
  servers = hits.slice((page - 1) * PER, page * PER);
  render(); pager();
  if ((q || tag) && !hits.length) $("#sgrid").innerHTML = `<p class="snote">No servers match that.</p>`;
}
function turn(n){ (full ? Promise.resolve(view(n)) : go(n)).then(() => $(".spage .hsechead").scrollIntoView({behavior: "smooth", block: "start"})); }

const refilter = () => full ? view(1) : render();
$("#q").addEventListener("input", refilter);
$("#tag").addEventListener("change", refilter);
$("#prev").addEventListener("click", () => turn(page - 1));
$("#next").addEventListener("click", () => turn(page + 1));
$("#refresh").addEventListener("click", () => go(page || 1, true));
document.addEventListener("click", e => {
  const t = e.target.closest("button,a"); if (!t) return;
  if (t.dataset.det){ const d = $("#sd" + t.dataset.det); d.hidden = !d.hidden; t.setAttribute("aria-expanded", !d.hidden); }
  if (t.dataset.copy){ navigator.clipboard && navigator.clipboard.writeText(t.dataset.copy).then(() => toast("Address copied"), () => toast(t.dataset.copy)); }
  if (t.dataset.join) openJoin(servers[+t.dataset.join]);
});
/* discover.html?q=...#servers (from the search box) starts with that search filled in */
{ const pq = new URLSearchParams(location.search).get("q"); if (pq && !$("#q").value) $("#q").value = pq; }
go(1);
}
