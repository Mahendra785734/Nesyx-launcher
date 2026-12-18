/* ============================================================
   Server list from TopEaglerServers (https://topeaglerservers.com).
   The site has no public API and doesn't send CORS headers, so a browser page on another
   site can't read it directly. This file:
     0. first shows data/servers.json, a saved copy that the GitHub Action in .github/workflows/servers.yml
        updates (GitHub runs it every few hours, not every 30 minutes as asked), then swaps in a live copy
        fetched through our own proxy, api/tes.js on Vercel, when the saved one is older than 10 minutes,
     1. then tries a direct fetch (works if the site ever allows it),
     2. then tries the public CORS proxies in PROXIES, in order,
     3. reads the server cards out of the returned HTML,
     4. and if all of that fails, shows the SNAPSHOT below so the page is never empty.
   Results are kept for 5 minutes per page so we don't hammer the site or the proxies.
   ============================================================ */
{
const SITE = "https://topeaglerservers.com";
/* Free public proxies. They can be slow, rate limited or go offline; add or reorder freely.
   Each entry turns a URL into the proxied URL. If you host your own proxy, put it first. */
/* Our own proxy: /api/tes (functions/[[path]].js on Cloudflare, api/tes.js on Vercel). Same-site there, cross-site (with CORS)
   elsewhere. scripts/fetch-servers.mjs runs this file with no location, so check for it first. */
const OWN = typeof location !== "undefined" && /\.(pages\.dev|workers\.dev|vercel\.app)$/.test(location.hostname) ? "/api/tes" : "https://featherlauncher.eaglercraftlaunchers.workers.dev/api/tes";
const ownURL = u => { const m = u.match(/\/page\/(\d+)/); return OWN + "?page=" + (m ? m[1] : 1); };
const PROXIES = [
  ownURL,
  u => "https://corsproxy.io/?url=" + encodeURIComponent(u),
  u => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u),
  u => "https://api.codetabs.com/v1/proxy/?quest=" + encodeURIComponent(u)
];
const TTL = 5 * 60 * 1000;
const TAGS = ["PvP","Economy","Survival","Minigames","Lifesteal","Factions","Skyblock","Creative","Prison","Bedwars","Skywars","KitPvP",
  "Anarchy","Roleplay","SMP","Hardcore","Parkour","Duels","Practice","Towny","Earth","RPG","MMORPG","Vanilla","Modded","Cracked","Crossplay","Hub","Gens","Oneblock","Boxpvp","Pixelmon"];
const TAGSET = new Map(TAGS.map(t => [t.toLowerCase(), t]));

/* Snapshot of page 1, taken 4 Dec 2026. Player counts here are from that moment, so the page labels them as such. */
const IMG = "https://storage.topeaglerservers.com/";
const SNAPSHOT = [
  {id:"071ed973", name:"BagelSMP", address:"wss://top.bagelsmp.com", players:824, online:true, tags:["Economy","Survival"], icon:IMG+"icons/071ed973-c03e96ad.avif?v=1796339275", desc:"Grind for loot and fight other players. Joinable on any version."},
  {id:"5d4c13a4", name:"KrypticMC", address:"wss://krypticmc.net", players:36, online:true, tags:["PvP","Economy","Minigames","Survival","Lifesteal"], icon:IMG+"icons/5d4c13a4.avif?v=1767853435", desc:"Network with minigames, KitPvP, Lifesteal, Prison, Bedwars, Skywars and more."},
  {id:"20be26e6", name:"Voidsent MC", address:"wss://mc.voidsent.net", players:120, online:true, tags:["PvP","Economy","Minigames","Survival"], icon:IMG+"icons/20be26e6.avif?v=1767853914", desc:"Factions, Survival, MMORPG and Spear/Mace practice. Plays on 1.8.8, 1.12 and 1.21."},
  {id:"1355cf9d", name:"ArchyverseV", address:"wss://mc.archyverse.org", players:37, online:true, tags:["PvP","Economy","Survival","Lifesteal"], icon:IMG+"icons/1355cf9d-a7c01d96.avif?v=1791887476", desc:"Survival, Lifesteal, KitPvP, BoxPvP and Duels. 1.8.8 to 26.2."},
  {id:"33c4d166", name:"StrengthNetwork", address:"wss://strengthnetwork.org", players:21, online:true, tags:["PvP","Economy","Survival"], icon:IMG+"icons/33c4d166-c808c44b.avif?v=1794175312", desc:"PvP, team building and a looting economy, with crossplay."},
  {id:"3f68e5e6", name:"Vanilla Network", address:"wss://vanillamc.org", players:47, online:true, tags:["PvP","Economy","Survival","Lifesteal"], icon:IMG+"icons/3f68e5e6-b2c7ab38.avif?v=1790370130", desc:"1.8 Factions PvP and 1.21 Survival with custom enchants, KoTH and a player economy."},
  {id:"ac4764ef", name:"GG SMP", address:"wss://ggsmp.net", players:15, online:true, tags:["Economy","Survival"], icon:IMG+"icons/ac4764ef.avif?v=1770403778", desc:"MMORPG with custom items, bosses and an economy. 1.8 and 1.12."},
  {id:"45b6e976", name:"SkeletonMC", address:"wss://eagler.skeletonmc.com", players:19, online:true, tags:["PvP","Economy","Survival"], icon:IMG+"icons/45b6e976-f8af53e2.avif?v=1791555458", desc:"Factions with custom enchants, dungeons, KoTH and weekly faction payouts. 1.12 to 26.3."},
  {id:"09139ddc", name:"Smileysmp", address:"wss://smileysmp.joe.dj", players:0, online:false, tags:["Economy","Survival"], icon:IMG+"icons/09139ddc-e46bdde5.avif?v=1796088444", desc:"Small, friendly SMP on 26.3."},
  {id:"c4b2092c", name:"CarrotCraft Network", address:"wss://eagler.carrot-craft.org", players:59, online:true, tags:["PvP","Economy","Survival"], icon:IMG+"icons/c4b2092c.avif?v=1767853110", desc:"Survival, Skyblock, Pitfall and Practice on Java, Eaglercraft and Bedrock."}
].map(s => ({...s, url: `${SITE}/server/${s.id}/${s.name.replace(/[^A-Za-z0-9]+/g, "-")}`}));

const clean = s => String(s || "").replace(/\s+/g, " ").trim();
const abs = u => { try { return new URL(u, SITE).href; } catch (e) { return ""; } };
/* Next.js wraps images as /_next/image?url=<real>&w=...; unwrap those */
function imgSrc(img){
  let s = img.getAttribute("src") || img.getAttribute("data-src") || (img.getAttribute("srcset") || "").split(/\s/)[0] || "";
  if (/\/_next\/image/.test(s)){ try { s = new URL(s, SITE).searchParams.get("url") || s; } catch (e) {} }
  return abs(s);
}
const SERVER_HREF = /\/server\/([0-9a-f]{6,12})(?:\/|$|\?)/i;
const idOf = a => (a.getAttribute("href") || "").match(SERVER_HREF)?.[1];

/* Reads the server cards from one page of the site's HTML. It doesn't depend on the site's class names:
   for each /server/<id>/ link it climbs to the biggest element that holds links to only that server,
   which is the card, then reads the parts it can recognise. */
function parse(html){
  /* React puts empty comments between pieces of text ("wss://<!-- -->host"); drop them so the pieces join up */
  const doc = new DOMParser().parseFromString(String(html).replace(/<!--\s*-->/g, ""), "text/html");
  doc.querySelectorAll("script,style,noscript,svg").forEach(n => n.remove());
  const links = [...doc.querySelectorAll("a[href]")].filter(idOf);
  const seen = new Set(), out = [];
  for (const a of links){
    const id = idOf(a); if (seen.has(id)) continue; seen.add(id);
    let card = a;
    while (card.parentElement && card.parentElement !== doc.body){
      const ids = new Set([...card.parentElement.querySelectorAll("a[href]")].map(idOf).filter(Boolean));
      if (ids.size > 1) break;
      card = card.parentElement;
    }
    /* the text of each innermost element, joined with spaces (textContent runs neighbouring elements together) */
    const leaves = [...card.querySelectorAll("*")].filter(n => !n.children.length).map(n => clean(n.textContent)).filter(Boolean);
    const text = leaves.join(" ");
    const rank = +((leaves.find(t => /^#\s*\d+$/.test(t)) || "").replace(/\D/g, "")) || null;
    const si = leaves.findIndex(t => /^(online|offline)$/i.test(t));
    const after = si >= 0 && /^\d[\d,]*$/.test(leaves[si + 1] || "") ? leaves[si + 1] : null;
    const address = (text.match(/wss?:\/\/[A-Za-z0-9.\-:_\/]+[A-Za-z0-9\/]/) ||
      [...card.querySelectorAll("[data-ip],[data-address],[data-clipboard-text],input[value]")].map(n => n.getAttribute("data-ip") || n.getAttribute("data-address") || n.getAttribute("data-clipboard-text") || n.value).filter(v => /^wss?:\/\//.test(v || "")))[0] || "";
    const imgs = [...card.querySelectorAll("img")];
    const icon = imgs.map(imgSrc).find(s => /\/icons?\//i.test(s)) || "";
    const banner = imgs.map(imgSrc).find(s => /\/banners?\//i.test(s)) || "";
    const slugName = decodeURIComponent((a.getAttribute("href").split("/")[3] || "").replace(/-/g, " "));
    const head = card.querySelector("h1,h2,h3,h4,h5");
    const name = clean(head && head.textContent) || links.filter(l => idOf(l) === id).map(l => clean(l.textContent)).filter(t => t && t.length < 40)[0] || slugName || "Server";
    const pm = after ? [after, after] : text.match(/(\d[\d,]*)\s*(?:\/\s*\d[\d,]*\s*)?(?:players?|online)\b/i) || text.match(/(?:players?|online)\s*:?\s*(\d[\d,]*)/i);
    const offline = si >= 0 ? /offline/i.test(leaves[si]) : /\boffline\b/i.test(text);
    const tags = [...new Set(leaves.map(t => TAGSET.get(t.toLowerCase())).filter(Boolean))];
    const desc = leaves.filter(t => t.length > 25 && !/wss?:\/\//.test(t) && t !== name).sort((x, y) => y.length - x.length)[0] || "";
    out.push({rank, id, name, address, players: pm ? +pm[1].replace(/,/g, "") : null, online: !offline, tags, icon, banner, desc, url: abs(a.getAttribute("href"))});
  }
  /* the ranked list has #1, #2... on each card; other boxes on the page (new servers etc.) don't */
  const ranked = out.filter(s => s.rank);
  if (ranked.length) out.splice(0, out.length, ...ranked.sort((x, y) => x.rank - y.rank));
  const pages = +(clean(doc.body && doc.body.textContent).match(/page\s+\d+\s+of\s+(\d+)/i) || [])[1] || null;
  return {servers: out, pages};
}

async function get(url){
  const tries = [url, ...PROXIES.map(p => p(url))];
  let last;
  for (const u of tries){
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 9000);
      const r = await fetch(u, {signal: ctl.signal}); clearTimeout(t);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const html = await r.text();
      const res = parse(html);
      if (res.servers.length) return {...res, via: u === url ? "direct" : new URL(u).host};
      last = new Error("no servers found in the page");
    } catch (e) { last = e; }
  }
  throw last || new Error("couldn't reach the site");
}

/* data/servers.json, made by the GitHub Action. Loaded once per page view. */
const PER = 10;
let saved;
function savedList(fresh){
  if (!saved || fresh) saved = fetch("data/servers.json", {cache: "no-store"})
    .then(r => r.ok ? r.json() : null)
    .then(j => j && Array.isArray(j.servers) && j.servers.length ? j : null)
    .catch(() => null);
  return saved;
}

async function load(page = 1, fresh = false){
  const j = await savedList(fresh);
  if (j){
    const servers = j.servers.slice((page - 1) * PER, page * PER);
    if (servers.length) return {servers, pages: Math.ceil(j.servers.length / PER), live: true, via: "data", at: Date.parse(j.updated) || Date.now()};
  }
  const key = "tes.page." + page;
  try { const c = JSON.parse(sessionStorage.getItem(key) || "null"); if (c && Date.now() - c.at < TTL) return {...c, cached: true}; } catch (e) {}
  try {
    const res = await get(page > 1 ? `${SITE}/page/${page}` : SITE + "/");
    const val = {...res, at: Date.now(), live: true};
    try { sessionStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    return val;
  } catch (e) {
    if (page === 1) return {servers: SNAPSHOT, pages: null, live: false, error: String(e.message || e), at: Date.parse("2026-12-04T06:00:00Z")};
    throw e;
  }
}

/* the whole saved list (all pages) from data/servers.json, or null if it isn't there */
async function all(fresh = false){
  const j = await savedList(fresh);
  return j ? {servers: j.servers, at: Date.parse(j.updated) || Date.now()} : null;
}

/* the same 10 pages fetched right now through our own proxy; null if that fails. Kept for 5 minutes. */
async function live(fresh = false){
  try { const c = JSON.parse(sessionStorage.getItem("tes.live") || "null"); if (!fresh && c && Date.now() - c.at < TTL) return c; } catch (e) {}
  try {
    const pages = await Promise.all(Array.from({length: 10}, async (_, i) => {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
      try { const r = await fetch(OWN + "?page=" + (i + 1), {signal: ctl.signal}); return r.ok ? parse(await r.text()).servers : []; }
      catch (e) { return []; } finally { clearTimeout(t); }
    }));
    if (!pages[0].length) return null;
    const seen = new Set(), servers = [];
    for (const s of pages.flat()) if (!seen.has(s.id)){ seen.add(s.id); servers.push(s); }
    servers.sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9));
    const val = {servers, at: Date.now(), live: true};
    try { sessionStorage.setItem("tes.live", JSON.stringify(val)); } catch (e) {}
    return val;
  } catch (e) { return null; }
}

window.TES = {SITE, load, all, live, parse, SNAPSHOT};
}
