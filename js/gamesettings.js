/* FeatherLauncher game settings: one set of vanilla options (mouse, video, sound, keybinds) shared by every client.
   Every Java Minecraft version, from Classic to 26.x, keeps its options as "name:value" lines (options.txt).
   The clients here keep that text in one of two places on this site:
     - localStorage "<namespace>.g", base64 and usually gzipped (Eaglercraft 1.8.8, 1.12.2, 1.13, 1.14, 1.20, 26.x and their clients)
     - an IndexedDB file system, as a file named options.txt ({path, data} records; most of the other versions)
   So instead of a list of clients, this finds every options file on the site, reads the settings we know
   out of it, and writes the shared ones back in the same format and wording that client already uses.
   It only changes settings a client already has a line for, so a client gets the shared settings once it
   has saved its options at least once (most do the first time they start).

   Shared copy: localStorage "eag.gamesettings" = {vals: {setting: value}, at}. "eag." so a signed-in
   player's settings follow them to other devices (js/account.js).
   Which way a setting moves: if a client's file now says something different from what we last saw there,
   the player changed it in that game, so it goes to the shared copy (and from there to every other client).
   Otherwise the shared copy (maybe edited on the Settings page) is written into the client.
   localStorage and IndexedDB belong to one site: clients that open on other sites keep their own settings. */
(function () {
  if (window.FGame) return;
  const KEY = "eag.gamesettings", SEEN = "featherapp.gsSeen";

  /* ---------- keys: LWJGL 2 codes (1.12.2 and older) <-> 1.13+ names ---------- */
  const LW = {1: "escape", 2: "1", 3: "2", 4: "3", 5: "4", 6: "5", 7: "6", 8: "7", 9: "8", 10: "9", 11: "0", 12: "minus", 13: "equal", 14: "backspace", 15: "tab",
    16: "q", 17: "w", 18: "e", 19: "r", 20: "t", 21: "y", 22: "u", 23: "i", 24: "o", 25: "p", 26: "left.bracket", 27: "right.bracket", 28: "enter", 29: "left.control",
    30: "a", 31: "s", 32: "d", 33: "f", 34: "g", 35: "h", 36: "j", 37: "k", 38: "l", 39: "semicolon", 40: "apostrophe", 41: "grave.accent", 42: "left.shift", 43: "backslash",
    44: "z", 45: "x", 46: "c", 47: "v", 48: "b", 49: "n", 50: "m", 51: "comma", 52: "period", 53: "slash", 54: "right.shift", 55: "keypad.multiply", 56: "left.alt", 57: "space",
    58: "caps.lock", 59: "f1", 60: "f2", 61: "f3", 62: "f4", 63: "f5", 64: "f6", 65: "f7", 66: "f8", 67: "f9", 68: "f10", 69: "num.lock", 70: "scroll.lock",
    71: "keypad.7", 72: "keypad.8", 73: "keypad.9", 74: "keypad.subtract", 75: "keypad.4", 76: "keypad.5", 77: "keypad.6", 78: "keypad.add", 79: "keypad.1", 80: "keypad.2",
    81: "keypad.3", 82: "keypad.0", 83: "keypad.decimal", 87: "f11", 88: "f12", 156: "keypad.enter", 157: "right.control", 181: "keypad.divide", 184: "right.alt",
    197: "pause", 199: "home", 200: "up", 201: "page.up", 203: "left", 205: "right", 207: "end", 208: "down", 209: "page.down", 210: "insert", 211: "delete",
    219: "left.win", 220: "right.win"};
  const LW_BACK = Object.fromEntries(Object.entries(LW).map(([c, n]) => [n, +c]));
  const MOUSE = ["left", "right", "middle"];
  /* our key names are the 1.13+ ones: key.keyboard.w, key.mouse.left, key.keyboard.unknown */
  function keyFromLwjgl(code) {
    code = +code;
    if (code === 0) return "key.keyboard.unknown";
    if (code < 0) { const b = code + 100; return "key.mouse." + (MOUSE[b] || String(b + 1)); }
    return LW[code] ? "key.keyboard." + LW[code] : null;
  }
  function keyToLwjgl(name) {
    if (name === "key.keyboard.unknown") return 0;
    let m = /^key\.mouse\.(.+)$/.exec(name);
    if (m) { const i = MOUSE.indexOf(m[1]); return i >= 0 ? i - 100 : (+m[1] ? +m[1] - 101 : null); }
    m = /^key\.keyboard\.(.+)$/.exec(name);
    return m && LW_BACK[m[1]] !== undefined ? LW_BACK[m[1]] : null;
  }
  /* what a person reads: "W", "Left Shift", "Mouse 4" */
  function keyLabel(name) {
    if (!name || name === "key.keyboard.unknown") return "None";
    let m = /^key\.mouse\.(.+)$/.exec(name);
    if (m) return {left: "Left Click", right: "Right Click", middle: "Middle Click"}[m[1]] || "Mouse " + m[1];
    m = /^key\.keyboard\.(.+)$/.exec(name);
    if (!m) return name;
    const n = m[1];
    if (n.length === 1) return n.toUpperCase();
    return n.replace("keypad.", "Numpad ").replace("grave.accent", "`").replace("left.win", "Left Meta").replace("right.win", "Right Meta")
      .split(".").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  }
  /* KeyboardEvent.code / mouse button -> our key name (for the Settings page's key picker) */
  function keyFromEvent(e) {
    /* browser buttons: 0 left, 1 middle, 2 right, 3 and 4 the side buttons (Minecraft's mouse 4 and 5) */
    if (e.type === "mousedown" || e.type === "pointerdown") return "key.mouse." + (["left", "middle", "right"][e.button] || String(e.button + 1));
    const c = e.code || "";
    let m;
    if ((m = /^Key([A-Z])$/.exec(c))) return "key.keyboard." + m[1].toLowerCase();
    if ((m = /^Digit(\d)$/.exec(c))) return "key.keyboard." + m[1];
    if ((m = /^F(\d+)$/.exec(c))) return "key.keyboard.f" + m[1];
    if ((m = /^Numpad(\d)$/.exec(c))) return "key.keyboard.keypad." + m[1];
    const T = {Escape: "escape", Minus: "minus", Equal: "equal", Backspace: "backspace", Tab: "tab", BracketLeft: "left.bracket", BracketRight: "right.bracket",
      Enter: "enter", ControlLeft: "left.control", ControlRight: "right.control", Semicolon: "semicolon", Quote: "apostrophe", Backquote: "grave.accent",
      ShiftLeft: "left.shift", ShiftRight: "right.shift", Backslash: "backslash", Comma: "comma", Period: "period", Slash: "slash", AltLeft: "left.alt",
      AltRight: "right.alt", Space: "space", CapsLock: "caps.lock", NumLock: "num.lock", ScrollLock: "scroll.lock", NumpadMultiply: "keypad.multiply",
      NumpadSubtract: "keypad.subtract", NumpadAdd: "keypad.add", NumpadDecimal: "keypad.decimal", NumpadEnter: "keypad.enter", NumpadDivide: "keypad.divide",
      Pause: "pause", Home: "home", End: "end", PageUp: "page.up", PageDown: "page.down", Insert: "insert", Delete: "delete",
      ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", MetaLeft: "left.win", MetaRight: "right.win"};
    return T[c] ? "key.keyboard." + T[c] : null;
  }

  /* ---------- the settings we share ---------- */
  const CLOUDS = {false: "off", fast: "fast", true: "fancy"};
  const SOUNDS = ["master", "music", "record", "weather", "block", "hostile", "neutral", "player", "ambient", "voice"];
  /* the keybinds the Settings page lists (any other key_ line a game has is shared too, by its name) */
  const KEYBINDS = [
    ["key.forward", "Walk forwards", "key.keyboard.w"], ["key.left", "Strafe left", "key.keyboard.a"], ["key.back", "Walk backwards", "key.keyboard.s"],
    ["key.right", "Strafe right", "key.keyboard.d"], ["key.jump", "Jump", "key.keyboard.space"], ["key.sneak", "Sneak", "key.keyboard.left.shift"],
    ["key.sprint", "Sprint", "key.keyboard.left.control"], ["key.attack", "Attack / destroy", "key.mouse.left"], ["key.use", "Use item / place block", "key.mouse.right"],
    ["key.pickItem", "Pick block", "key.mouse.middle"], ["key.drop", "Drop item", "key.keyboard.q"], ["key.inventory", "Inventory", "key.keyboard.e"],
    ["key.swapOffhand", "Swap item to offhand", "key.keyboard.f"], ["key.chat", "Open chat", "key.keyboard.t"], ["key.command", "Open command", "key.keyboard.slash"],
    ["key.playerlist", "List players", "key.keyboard.tab"], ["key.screenshot", "Take screenshot", "key.keyboard.f2"],
    ["key.togglePerspective", "Toggle perspective", "key.keyboard.f5"], ["key.smoothCamera", "Cinematic camera", "key.keyboard.unknown"],
    ["key.fullscreen", "Toggle fullscreen", "key.keyboard.f11"], ["key.advancements", "Advancements", "key.keyboard.l"],
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ["key.hotbar." + i, "Hotbar slot " + i, "key.keyboard." + i])
  ];
  /* defaults: what a fresh 1.8-1.12 game starts with (used when nothing has been saved yet) */
  const DEFAULTS = Object.assign({
    mouseSensitivity: 0.5, invertYMouse: false, fov: 70, gamma: 0.5, renderDistance: 8, guiScale: 0, maxFps: 120, vsync: true,
    fancyGraphics: true, clouds: "fancy", particles: 0, bobView: true, smoothLighting: true, entityShadows: true, autoJump: false
  }, Object.fromEntries(SOUNDS.map(s => ["vol_" + s, 1])), Object.fromEntries(KEYBINDS.map(k => [k[0], k[2]])));

  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };
  const bool = v => v === "true" ? true : v === "false" ? false : null;
  const r3 = n => Math.round(n * 1000) / 1000;
  const unq = v => v.length > 1 && v[0] === '"' && v[v.length - 1] === '"' ? v.slice(1, -1) : v;
  /* one keybind under two names: 1.9-1.12 call it swapHands, 1.13+ swapOffhand */
  const ALIAS = {"key.swapHands": "key.swapOffhand"};
  const SIMPLE_NUM = ["mouseSensitivity", "gamma", "renderDistance", "guiScale", "maxFps", "particles"];
  const SIMPLE_BOOL = ["invertYMouse", "bobView", "entityShadows", "autoJump"];

  /* one options file's lines -> the shared settings it holds */
  function read(map) {
    const o = {};
    const g = k => map.has(k) ? unq(map.get(k)) : undefined;
    for (const k of SIMPLE_NUM) { const v = g(k); if (v !== undefined && num(v) !== null) o[k] = r3(num(v)); }
    for (const k of SIMPLE_BOOL) { const v = g(k); if (v !== undefined && bool(v) !== null) o[k] = bool(v); }
    if (o.renderDistance === undefined && g("viewDistance") !== undefined) o.renderDistance = [16, 8, 4, 2][num(g("viewDistance"))] || 8;
    let v;
    if ((v = g("fov")) !== undefined && num(v) !== null) { const n = num(v); o.fov = Math.round(Math.abs(n) <= 1 ? 70 + n * 40 : n); }
    if ((v = g("enableVsync")) !== undefined || (v = g("enableVsyncEag")) !== undefined) { if (bool(v) !== null) o.vsync = bool(v); }
    if ((v = g("fancyGraphics")) !== undefined && bool(v) !== null) o.fancyGraphics = bool(v);
    else if ((v = g("graphicsMode")) !== undefined && num(v) !== null) o.fancyGraphics = num(v) >= 1;
    if ((v = g("renderClouds")) !== undefined && CLOUDS[v]) o.clouds = CLOUDS[v];
    else if ((v = g("clouds")) !== undefined && bool(v) !== null) o.clouds = bool(v) ? "fancy" : "off";
    if ((v = g("ao")) !== undefined) o.smoothLighting = bool(v) !== null ? bool(v) : num(v) > 0;
    for (const s of SOUNDS) if ((v = g("soundCategory_" + s)) !== undefined && num(v) !== null) o["vol_" + s] = r3(num(v));
    if (o.vol_master === undefined && (v = g("sound")) !== undefined && num(v) !== null) o.vol_master = r3(num(v));
    if (o.vol_music === undefined && (v = g("music")) !== undefined && num(v) !== null) o.vol_music = r3(num(v));
    for (const [k, raw] of map) {
      if (!k.startsWith("key_")) continue;
      const val = unq(raw), name = /^-?\d+$/.test(val) ? keyFromLwjgl(val) : /^key\.(keyboard|mouse)\./.test(val) ? val : null;
      if (name) o[ALIAS[k.slice(4)] || k.slice(4)] = name;
    }
    return o;
  }
  /* writes the shared settings into one options file's lines, in that file's own wording; returns true if anything changed */
  function write(map, vals) {
    let changed = false;
    const put = (k, v) => {
      if (!map.has(k)) return;
      const old = map.get(k), q = old.length > 1 && old[0] === '"';
      const s = q ? '"' + v + '"' : String(v);
      if (old !== s) { map.set(k, s); changed = true; }
    };
    const fmt = (old, n) => Number.isInteger(n) && !/\./.test(unq(old)) ? String(n) : (Number.isInteger(n) ? n.toFixed(1) : String(n));
    const has = k => vals[k] !== undefined && vals[k] !== null;
    for (const k of SIMPLE_NUM) if (has(k) && map.has(k)) put(k, fmt(map.get(k), vals[k]));
    for (const k of SIMPLE_BOOL) if (has(k)) put(k, vals[k]);
    if (has("renderDistance") && map.has("viewDistance")) { const d = vals.renderDistance; put("viewDistance", d >= 12 ? 0 : d >= 6 ? 1 : d >= 3 ? 2 : 3); }
    if (has("fov") && map.has("fov")) {
      const old = unq(map.get("fov")), n = num(old);
      /* 1.8-1.18 (and 1.5 and older) keep (fov - 70) / 40; 1.19+ keep the degrees */
      if (n !== null && Math.abs(n) <= 1) put("fov", fmt(old, r3(Math.max(-1, Math.min(1, (vals.fov - 70) / 40)))));
      else put("fov", String(Math.round(vals.fov)));
    }
    if (has("vsync")) { put("enableVsync", vals.vsync); put("enableVsyncEag", vals.vsync); }
    if (has("fancyGraphics")) {
      put("fancyGraphics", vals.fancyGraphics);
      if (map.has("graphicsMode")) { const g = num(unq(map.get("graphicsMode"))); if ((g >= 1) !== vals.fancyGraphics) put("graphicsMode", vals.fancyGraphics ? 1 : 0); }
    }
    if (has("clouds")) {
      put("renderClouds", {off: "false", fast: "fast", fancy: "true"}[vals.clouds]);
      put("clouds", vals.clouds !== "off");
    }
    if (has("smoothLighting") && map.has("ao")) {
      const old = unq(map.get("ao"));
      put("ao", bool(old) !== null ? vals.smoothLighting : (vals.smoothLighting ? (num(old) > 0 ? num(old) : 2) : 0));
    }
    for (const s of SOUNDS) if (has("vol_" + s) && map.has("soundCategory_" + s)) put("soundCategory_" + s, fmt(map.get("soundCategory_" + s), vals["vol_" + s]));
    if (has("vol_master") && !map.has("soundCategory_master") && map.has("sound")) put("sound", fmt(map.get("sound"), vals.vol_master));
    if (has("vol_music") && !map.has("soundCategory_music") && map.has("music")) put("music", fmt(map.get("music"), vals.vol_music));
    for (const k of [...map.keys()]) {
      if (!k.startsWith("key_")) continue;
      const want = vals[ALIAS[k.slice(4)] || k.slice(4)];
      if (!want) continue;
      const old = unq(map.get(k));
      if (/^-?\d+$/.test(old)) { const c = keyToLwjgl(want); if (c !== null) put(k, c); }
      else if (/^key\./.test(old)) put(k, want);
    }
    return changed;
  }
  /* options text <-> ordered map */
  function parse(text) {
    const map = new Map(), order = [];
    for (const line of text.split(/\r?\n/)) {
      const i = line.indexOf(":");
      if (i <= 0) { order.push([null, line]); continue; }
      const k = line.slice(0, i);
      map.set(k, line.slice(i + 1)); order.push([k]);
    }
    return {map, order};
  }
  function serialize(p) { return p.order.map(([k, line]) => k === null ? line : k + ":" + p.map.get(k)).join("\n"); }
  const looksLikeOptions = t => typeof t === "string" && /(^|\n)(mouseSensitivity|invertYMouse|key_key\.forward):/.test(t);

  /* ---------- bytes ---------- */
  const pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
  const gunzip = b => pipe(b, new DecompressionStream("gzip"));
  const gzip = b => pipe(b, new CompressionStream("gzip"));
  const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const toB64 = b => { let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); };
  const utf8 = new TextDecoder(), enc = new TextEncoder();
  const toBytes = v => v instanceof ArrayBuffer ? new Uint8Array(v) : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : null;
  async function decodeBytes(b) {
    if (b[0] === 0x1f && b[1] === 0x8b) return {text: utf8.decode(await gunzip(b)), gz: true};
    return {text: utf8.decode(b), gz: false};
  }

  /* ---------- where options files are ---------- */
  /* localStorage "<namespace>.g" */
  async function lsPlaces() {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!/\.g$/.test(k)) continue;
      const s = localStorage.getItem(k);
      try {
        let text, gz = false, b64 = true;
        if (looksLikeOptions(s)) { text = s; b64 = false; }
        else { const d = await decodeBytes(fromB64(s)); text = d.text; gz = d.gz; }
        if (!looksLikeOptions(text)) continue;
        out.push({id: "ls:" + k, text, save: async t => {
          let b = enc.encode(t); if (gz) b = await gzip(b);
          localStorage.setItem(k, b64 ? toB64(b) : t);
        }});
      } catch (e) {}
    }
    return out;
  }
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  /* opens a database that already exists (never makes a new one) */
  function openDB(name) {
    return new Promise((ok, no) => {
      let r; try { r = indexedDB.open(name); } catch (e) { return no(e); }
      r.onupgradeneeded = () => { try { r.transaction.abort(); } catch (e) {} };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
      r.onblocked = () => no(new Error("blocked"));
    });
  }
  /* IndexedDB file systems: any record whose key is a path ending in options.txt */
  async function idbPlaces() {
    if (!indexedDB.databases) return [];
    let dbs = [];
    try { dbs = await indexedDB.databases(); } catch (e) { return []; }
    const out = [];
    for (const {name} of dbs) {
      if (!name || /firebase|firestore|workbox|keyval/i.test(name)) continue;
      let db;
      try { db = await openDB(name); } catch (e) { continue; }
      try {
        for (const store of db.objectStoreNames) {
          const os = db.transaction(store, "readonly").objectStore(store);
          /* keys are paths, or [path] when the store's key is ["path"] */
          const pathOf = k => typeof k === "string" ? k : Array.isArray(k) && typeof k[0] === "string" ? k[0] : "";
          const keys = (await req(os.getAllKeys())).filter(k => /(^|\/)options\.txt$/.test(pathOf(k)));
          for (const key of keys) {
            const rec = await req(db.transaction(store, "readonly").objectStore(store).get(key));
            const field = rec && typeof rec === "object" && !toBytes(rec) ? (toBytes(rec.data) ? "data" : null) : null;
            const bytes = field ? toBytes(rec.data) : toBytes(rec);
            if (!bytes && typeof rec !== "string") continue;
            const d = bytes ? await decodeBytes(bytes) : {text: rec, gz: false};
            if (!looksLikeOptions(d.text)) continue;
            out.push({id: "idb:" + name + "|" + store + "|" + pathOf(key), text: d.text, save: async t => {
              let b = enc.encode(t); if (d.gz) b = await gzip(b);
              const db2 = await openDB(name);
              try {
                const tx = db2.transaction(store, "readwrite"), st = tx.objectStore(store);
                const cur = await req(st.get(key));
                let val;
                if (typeof cur === "string") val = t;
                else if (cur && field) val = Object.assign({}, cur, {data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)});
                else val = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
                if (st.keyPath) st.put(val); else st.put(val, key);
                await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error); });
              } finally { db2.close(); }
            }});
          }
        }
      } catch (e) { console.warn("[game settings]", name, e); }
      finally { db.close(); }
    }
    return out;
  }

  /* ---------- the shared copy ---------- */
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } };
  const store = rec => localStorage.setItem(KEY, JSON.stringify(rec));
  const loadSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN) || "{}"); } catch (e) { return {}; } };
  const same = (a, b) => typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 0.0015 : a === b;
  function get() { const r = load(); return Object.assign({}, DEFAULTS, r && r.vals); }

  let running = null, again = false;
  /* reads every client's options, takes in what was changed inside a game, and writes the shared settings back out */
  function sync() {
    if (running) { again = true; return running; }
    running = (async () => {
      try { return await syncOnce(); }
      catch (e) { console.warn("[game settings]", e); return {places: 0}; }
      finally {
        running = null;
        if (again) { again = false; sync(); }
      }
    })();
    return running;
  }
  async function syncOnce() {
    const places = [...await lsPlaces(), ...await idbPlaces()];
    const seen = loadSeen();
    let rec = load();
    rec = rec || {vals: {}, at: 0};
    const vals = rec.vals;
    let changed = false;
    const parsed = places.map(p => Object.assign(p, {p: parse(p.text)}));
    for (const p of parsed) {
      const now = read(p.p.map), before = seen[p.id];
      /* a client we haven't seen before: we can't tell its own defaults from what the player picked there,
         so nothing is taken from it this time; from now on, whatever changes in it is shared */
      if (!before) continue;
      for (const k in now) if (!same(now[k], before[k]) && !same(now[k], vals[k])) { vals[k] = now[k]; changed = true; }
    }
    if (changed) { rec.at = Date.now(); store(rec); }
    let wrote = 0;
    for (const p of parsed) {
      if (write(p.p.map, vals)) {
        try { await p.save(serialize(p.p)); wrote++; } catch (e) { console.warn("[game settings] couldn't write", p.id, e); continue; }
      }
      seen[p.id] = read(p.p.map);
    }
    localStorage.setItem(SEEN, JSON.stringify(seen));
    if (changed || wrote) document.dispatchEvent(new CustomEvent("feather-gamesettings", {detail: {vals: get()}}));
    return {places: places.length, wrote, ids: places.map(p => p.id)};
  }
  /* the Settings page: change shared settings, then write them into every client */
  function set(changes) {
    const rec = load() || {vals: {}, at: 0};
    Object.assign(rec.vals, changes);
    rec.at = Date.now();
    store(rec);
    return sync();
  }
  function reset() { localStorage.setItem(KEY, JSON.stringify({vals: Object.assign({}, DEFAULTS), at: Date.now()})); return sync(); }

  /* a game running in a frame on this page saves to localStorage: pass the change on to the other clients */
  let t = 0;
  addEventListener("storage", e => { if (e.key && /\.g$/.test(e.key)) { clearTimeout(t); t = setTimeout(sync, 1500); } else if (e.key === KEY) sync(); });

  const ready = new Promise(ok => setTimeout(ok, 0)).then(sync);
  window.FGame = {KEY, DEFAULTS, KEYBINDS, SOUNDS, get, set, reset, sync, ready, keyLabel, keyFromEvent, keyFromLwjgl, keyToLwjgl, parse, serialize, read, write};
})();
