/* FeatherLauncher skins: one skin, saved into every client that keeps its skin where the launcher can reach it.
   Eaglercraft clients keep the player profile (username, chosen skin, custom skins, capes) in localStorage under
   "<namespace>.p" as base64 NBT: gzipped in EaglercraftX 1.8.8 / 1.12.2 and their clients, plain in Eaglercraft 26.x.
   Fields: presetSkin (int, -1 = use a custom skin), customSkin (int, index in skins), username (string),
   skins (list of {name, data: 16384 bytes, 64x64 pixels as A,B,G,R, model: 0 Steve / 1 Alex}), capes...
   localStorage belongs to one site, so only clients served from this site (or the second site on the same
   github.io address) share it. Clients that open on eaglercraft.com or other sites keep their own skins. */
(function () {
  if (window.FSkins) return;
  const SKIN_NAME = "FeatherLauncher";
  /* ---------- NBT ---------- */
  function readNBT(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let p = 0;
    const str = () => { const n = dv.getUint16(p); p += 2; const s = new TextDecoder().decode(bytes.subarray(p, p + n)); p += n; return s; };
    const val = t => {
      switch (t) {
        case 1: return {t, v: dv.getInt8(p++)};
        case 2: { const v = dv.getInt16(p); p += 2; return {t, v}; }
        case 3: { const v = dv.getInt32(p); p += 4; return {t, v}; }
        case 4: { const v = dv.getBigInt64(p); p += 8; return {t, v}; }
        case 5: { const v = dv.getFloat32(p); p += 4; return {t, v}; }
        case 6: { const v = dv.getFloat64(p); p += 8; return {t, v}; }
        case 7: { const n = dv.getInt32(p); p += 4; const v = bytes.slice(p, p + n); p += n; return {t, v}; }
        case 8: return {t, v: str()};
        case 9: { const et = dv.getInt8(p++), n = dv.getInt32(p); p += 4; const v = []; for (let i = 0; i < n; i++) v.push(val(et)); return {t, et, v}; }
        case 10: { const v = new Map(); for (;;) { const ct = dv.getInt8(p++); if (ct === 0) break; const k = str(); v.set(k, val(ct)); } return {t, v}; }
        case 11: { const n = dv.getInt32(p); p += 4; const v = []; for (let i = 0; i < n; i++, p += 4) v.push(dv.getInt32(p)); return {t, v}; }
        case 12: { const n = dv.getInt32(p); p += 4; const v = []; for (let i = 0; i < n; i++, p += 8) v.push(dv.getBigInt64(p)); return {t, v}; }
        default: throw new Error("bad NBT tag " + t);
      }
    };
    if (bytes[p++] !== 10) throw new Error("not an NBT compound");
    str();
    return val(10);
  }
  function writeNBT(root) {
    const out = []; const enc = new TextEncoder();
    const u8 = n => out.push(n & 255), u16 = n => out.push((n >> 8) & 255, n & 255), i32 = n => out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
    const str = s => { const b = enc.encode(s); u16(b.length); for (const x of b) out.push(x); };
    const num = (n, fn) => { const dv = new DataView(new ArrayBuffer(8)); dv[fn](0, n); return new Uint8Array(dv.buffer, 0, {setInt16: 2, setFloat32: 4, setFloat64: 8, setBigInt64: 8}[fn]); };
    const val = x => {
      switch (x.t) {
        case 1: u8(x.v); break;
        case 2: out.push(...num(x.v, "setInt16")); break;
        case 3: i32(x.v); break;
        case 4: out.push(...num(x.v, "setBigInt64")); break;
        case 5: out.push(...num(x.v, "setFloat32")); break;
        case 6: out.push(...num(x.v, "setFloat64")); break;
        case 7: i32(x.v.length); for (const b of x.v) out.push(b); break;
        case 8: str(x.v); break;
        case 9: u8(x.v.length ? x.v[0].t : (x.et || 0)); i32(x.v.length); x.v.forEach(val); break;
        case 10: for (const [k, c] of x.v) { u8(c.t); str(k); val(c); } u8(0); break;
        case 11: i32(x.v.length); x.v.forEach(i32); break;
        case 12: i32(x.v.length); x.v.forEach(n => out.push(...num(n, "setBigInt64"))); break;
      }
    };
    u8(10); str(""); val(root);
    return new Uint8Array(out);
  }
  /* ---------- gzip / base64 ---------- */
  const pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
  const gunzip = b => pipe(b, new DecompressionStream("gzip"));
  const gzip = b => pipe(b, new CompressionStream("gzip"));
  const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const toB64 = b => { let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); };

  /* ---------- skin pictures ---------- */
  /* any 64x64 or 64x32 skin picture -> 64x64 canvas (old 64x32 skins get their left arm and leg mirrored in, like the game does) */
  function to64(img) {
    if (img.width !== 64 || (img.height !== 64 && img.height !== 32)) throw new Error("Skins must be 64x64 or 64x32 pixels (this one is " + img.width + "x" + img.height + ")");
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"); g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0);
    if (img.height === 32) {
      const flip = (sx, sy, w, h, dx, dy) => { g.save(); g.translate(dx + w, dy); g.scale(-1, 1); g.drawImage(img, sx, sy, w, h, 0, 0, w, h); g.restore(); };
      /* leg (0,16) -> (16,48), arm (40,16) -> (32,48), each face mirrored (same as SkinConverter.convert64x32to64x64) */
      for (const [ox, oy, dx, dy] of [[0, 16, 16, 48], [40, 16, 32, 48]]) {
        flip(ox + 4, oy, 4, 4, dx + 4, dy); flip(ox + 8, oy, 4, 4, dx + 8, dy);
        flip(ox + 0, oy + 4, 4, 12, dx + 8, dy + 4); flip(ox + 4, oy + 4, 4, 12, dx + 4, dy + 4);
        flip(ox + 8, oy + 4, 4, 12, dx + 0, dy + 4); flip(ox + 12, oy + 4, 4, 12, dx + 12, dy + 4);
      }
    }
    return c;
  }
  /* 64x64 canvas -> the 16384 bytes the game keeps (A,B,G,R per pixel, checked in 1.8.8 and 26.3; body front forced opaque like the game does) */
  function rawSkin(c) {
    const px = c.getContext("2d").getImageData(0, 0, 64, 64).data, out = new Uint8Array(16384);
    for (let i = 0; i < 16384; i += 4) { out[i] = px[i + 3]; out[i + 1] = px[i + 2]; out[i + 2] = px[i + 1]; out[i + 3] = px[i]; }
    for (let y = 20; y < 32; y++) for (let x = 16; x < 40; x++) out[(y << 8) | (x << 2)] = 255;
    return out;
  }
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That file isn't a picture the browser can open")); i.src = src; });

  /* ---------- profiles ---------- */
  /* Where clients keep their profile on this site. gz: the format a fresh profile is written in. */
  const TARGETS = [
    {ns: "_eaglercraftX", gz: true, label: "EaglercraftX 1.8.8, Eaglercraft 26.x and their clients"},
    {ns: "_eaglercraft_1.12", gz: true, label: "Eaglercraft 1.12.2 and its clients"},
    /* 26.4 has its own name so it doesn't read the 1.8.8 clients' settings (it crashed on them). It plays as the
       name in "<ns>.username" (base64), so the launcher's name is written there and into the profile too. */
    {ns: "_eaglercraft26", gz: false, user: true, label: "Eaglercraft 26.4"}
  ];
  async function readProfile(ns) {
    const s = localStorage.getItem(ns + ".p");
    if (!s) return null;
    let b = fromB64(s), gz = false;
    if (b[0] === 0x1f && b[1] === 0x8b) { b = await gunzip(b); gz = true; }
    return {root: readNBT(b), gz};
  }
  function newRoot(username) {
    return {t: 10, v: new Map([["presetSkin", {t: 3, v: 0}], ["customSkin", {t: 3, v: -1}], ["presetCape", {t: 3, v: 0}], ["customCape", {t: 3, v: -1}],
      ["username", {t: 8, v: username}], ["skins", {t: 9, et: 10, v: []}], ["capes", {t: 9, et: 10, v: []}]])};
  }
  /* puts the skin into one client family's profile, keeping its username, other skins and capes */
  async function applyTo(t, skin, username) {
    let prof = null;
    try { prof = await readProfile(t.ns); } catch (e) { prof = null; }
    const root = prof ? prof.root : newRoot(username || "");
    const m = root.v;
    let list = m.get("skins");
    if (!list || list.t !== 9) { list = {t: 9, et: 10, v: []}; m.set("skins", list); }
    let i = list.v.findIndex(s => s.t === 10 && s.v.get("name") && s.v.get("name").v === SKIN_NAME);
    const entry = {t: 10, v: new Map([["name", {t: 8, v: SKIN_NAME}], ["data", {t: 7, v: skin.data}], ["model", {t: 1, v: skin.slim ? 1 : 0}]])};
    if (i < 0) { list.v.push(entry); i = list.v.length - 1; } else list.v[i] = entry;
    m.set("presetSkin", {t: 3, v: -1});
    m.set("customSkin", {t: 3, v: i});
    if (username && (t.user || !m.get("username") || !m.get("username").v)) m.set("username", {t: 8, v: username});
    if (username && t.user) localStorage.setItem(t.ns + ".username", toB64(new TextEncoder().encode(username)));
    let bytes = writeNBT(root);
    if (prof ? prof.gz : t.gz) bytes = await gzip(bytes);
    localStorage.setItem(t.ns + ".p", toB64(bytes));
  }
  /* takes the FeatherLauncher skin back out of one client family's profile */
  async function removeFrom(t) {
    let prof; try { prof = await readProfile(t.ns); } catch (e) { return; }
    if (!prof) return;
    const m = prof.root.v, list = m.get("skins");
    if (!list || list.t !== 9) return;
    const i = list.v.findIndex(s => s.t === 10 && s.v.get("name") && s.v.get("name").v === SKIN_NAME);
    if (i < 0) return;
    list.v.splice(i, 1);
    const cur = m.get("customSkin") ? m.get("customSkin").v : -1, pre = m.get("presetSkin") ? m.get("presetSkin").v : 0;
    if (pre === -1 && cur === i) { m.set("presetSkin", {t: 3, v: 0}); m.set("customSkin", {t: 3, v: -1}); }
    else if (cur > i) m.set("customSkin", {t: 3, v: cur - 1});
    let bytes = writeNBT(prof.root);
    if (prof.gz) bytes = await gzip(bytes);
    localStorage.setItem(t.ns + ".p", toB64(bytes));
  }

  /* the launcher's own copy: {png: data URL of the 64x64 skin, slim, name, at}.
     "eag." so a signed-in player's skin follows them to other devices (js/account.js). */
  const KEY = "eag.skin", APPLIED = "featherapp.skinApplied";
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } };
  async function fromSrc(src) { return to64(await loadImg(src)); }
  /* (re)writes the saved skin into every profile */
  const launcherName = () => { try { return (localStorage.getItem("eag.name") || "").replace(/[^A-Za-z0-9_]/g, "_").slice(0, 16); } catch (e) { return ""; } };
  /* only: write just these targets (a client added since the skin was last written) */
  async function syncAll(rec, only) {
    rec = rec || saved();
    if (!rec) return;
    const data = rawSkin(await fromSrc(rec.png)), user = launcherName();
    for (const t of only || TARGETS) { try { await applyTo(t, {data, slim: rec.slim}, user); } catch (e) { console.warn("[skins]", t.ns, e); } }
    if (!only) localStorage.setItem(APPLIED, String(rec.at));
  }
  /* clients that play as "<ns>.username" (26.4) follow the launcher's name whenever it changes */
  async function syncNames() {
    const user = launcherName();
    if (!user) return;
    const b64 = toB64(new TextEncoder().encode(user));
    for (const t of TARGETS) {
      if (!t.user || localStorage.getItem(t.ns + ".username") === b64) continue;
      localStorage.setItem(t.ns + ".username", b64);
      let prof = null; try { prof = await readProfile(t.ns); } catch (e) {}
      if (!prof) continue;
      prof.root.v.set("username", {t: 8, v: user});
      let bytes = writeNBT(prof.root);
      if (prof.gz) bytes = await gzip(bytes);
      localStorage.setItem(t.ns + ".p", toB64(bytes));
    }
  }
  async function setSkin(canvas, opt) {
    const rec = {png: canvas.toDataURL("image/png"), slim: !!opt.slim, name: opt.name || "", at: Date.now()};
    localStorage.setItem(KEY, JSON.stringify(rec));
    await syncAll(rec);
    return rec;
  }
  async function clearSkin() {
    localStorage.removeItem(KEY);
    for (const t of TARGETS) { try { await removeFrom(t); } catch (e) {} }
    localStorage.removeItem(APPLIED);
  }
  /* every launcher page: if the skin changed since it was last written (picked on another device and synced
     by sign-in, or removed there), bring the game profiles up to date. A skin picked inside a game stays picked
     until the skin here changes again. */
  const ready = (async () => {
    try {
      const rec = saved(), done = localStorage.getItem(APPLIED);
      if (rec && done !== String(rec.at)) await syncAll(rec);
      else if (!rec && done) await clearSkin();
      else if (rec) { const missing = TARGETS.filter(t => localStorage.getItem(t.ns + ".p") === null); if (missing.length) await syncAll(rec, missing); }
      await syncNames();
    } catch (e) { console.warn("[skins]", e); }
  })();
  window.FSkins = {TARGETS, SKIN_NAME, readNBT, writeNBT, readProfile, to64, rawSkin, fromSrc, setSkin, syncAll, syncNames, clearSkin, saved, ready};
})();
