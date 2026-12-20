/* Nesyx Launcher world backups: finds singleplayer worlds that clients saved in this site's browser storage,
   packs one into a single file, and puts a packed world back.

   How the clients save worlds (checked in a real browser, Dec 2026):
   every Eaglercraft client keeps its files in an IndexedDB database with one object store, "filesystem",
   keyed by ["path"] (an array key path, so keys are ["worlds/..."]), one record per file: {path, data: ArrayBuffer} (Beta/Indev add {directory, lastModified}).
     _net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_worlds    EaglercraftX 1.8.8, 26.x and their clients
     _net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_12_2_worlds   1.12.2 and its clients
     _net_PeytonPlayz585_eaglercraft_beta_IndexedDBFilesystem_1_7_3             Beta 1.7.3 (minecraft/saves/...)
     _net_lax1dude_eaglercraft_beta_IndexedDBFilesystem_1_3, ..._indev_..., eagStorage2 (1.5.2)
   A world is a folder with a level.dat in it: "worlds/New World/level.dat", "worlds/New World/level0/...".
   1.8.8-style clients also list world folders, one per line, in "worlds_list.txt"; a restored world is added there.
   IndexedDB belongs to one site, so only clients that run on this site are seen (on github.io that includes the
   clientextras site, which has the same address). Clients that open on eaglercraft.com keep their own worlds.

   Backup file (.flworld): gzip of  "FLWB" 1 | u32 meta length | meta JSON | file bytes one after another.
   meta = {v, db, store, root, folder, name, label, at, site, size, lists: [list files that named the world],
           files: [{r: the record without its data, n: data length, or -1 when it had no data}]}  */
(function () {
  if (window.FWorlds) return;
  const STORE = "filesystem";
  const MAGIC = [70, 76, 87, 66]; /* FLWB */
  const FAMILIES = [
    [/PlatformFilesystem_1_8_8_worlds$/, "1.8.8, 26.x and their clients"],
    [/PlatformFilesystem_1_12_2_worlds$/, "1.12.2 and its clients"],
    [/PlatformFilesystem_1_14_4_worlds$/, "1.14.4 and its clients"],
    [/IndexedDBFilesystem_1_7_3$/, "Beta 1.7.3"],
    [/beta_IndexedDBFilesystem_1_3$/, "Beta 1.3"],
    [/indev/i, "Indev"],
    [/^eagStorage2$/, "1.5.2"],
    [/1_5_2/, "1.5.2"]
  ];
  /* used when the browser can't list its databases (older Firefox and Safari) */
  const KNOWN = ["_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_worlds", "_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_12_2_worlds",
    "_net_PeytonPlayz585_eaglercraft_beta_IndexedDBFilesystem_1_7_3", "_net_lax1dude_eaglercraft_beta_IndexedDBFilesystem_1_3",
    "_net_peytonplayz585_minecraft_indev_IndexedDBFilesystem", "eagStorage2"];
  const label = db => { for (const [re, l] of FAMILIES) if (re.test(db)) return l; return db.replace(/^_net_[a-z0-9]+_/i, "").replace(/_/g, " "); };

  /* ---------- IndexedDB ---------- */
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const done = tx => new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error || new Error("cancelled")); });
  /* opens a database that is already there, without creating it (returns null if it isn't) */
  function openOld(name) {
    return new Promise(ok => {
      let made = false;
      const r = indexedDB.open(name);
      r.onupgradeneeded = () => { made = true; r.transaction.abort(); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { if (made) indexedDB.deleteDatabase(name); ok(null); };
      r.onblocked = () => ok(null);
    });
  }
  /* opens a game's database to put a world back, making it (as the game would) if this browser never ran that client */
  function openForWrite(name) {
    return new Promise((ok, no) => {
      const r = indexedDB.open(name);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, {keyPath: ["path"]}); };
      r.onsuccess = () => {
        const db = r.result;
        if (db.objectStoreNames.contains(STORE)) return ok(db);
        /* there but without the store: add it in a new version */
        const v = db.version + 1; db.close();
        const r2 = indexedDB.open(name, v);
        r2.onupgradeneeded = () => r2.result.createObjectStore(STORE, {keyPath: ["path"]});
        r2.onsuccess = () => ok(r2.result); r2.onerror = () => no(r2.error);
      };
      r.onerror = () => no(r.error);
      r.onblocked = () => no(new Error("Close any game tabs and try again."));
    });
  }
  /* keys are ["path"] in every client seen so far; plain "path" keys are handled too */
  const arr = st => Array.isArray(st.keyPath);
  const K = (st, p) => arr(st) ? [p] : p;
  const kstr = k => Array.isArray(k) ? k[0] : k;
  const under = (st, root) => IDBKeyRange.bound(K(st, root + "/"), K(st, root + "/\uffff"));
  async function dbNames() {
    if (indexedDB.databases) { try { return (await indexedDB.databases()).map(d => d.name).filter(Boolean); } catch (e) {} }
    return KNOWN;
  }

  /* ---------- NBT (level.dat) ---------- */
  const pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
  /* game files are padded after the gzip data, which DecompressionStream calls an error once it has
     unpacked everything, so keep what came out before the error */
  async function gunzip(bytes) {
    const rd = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader(), parts = [];
    let n = 0;
    try { for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; } }
    catch (e) { if (!n) throw e; }
    const out = new Uint8Array(n); let p = 0; for (const c of parts) { out.set(c, p); p += c.length; }
    return out;
  }
  const gzip = b => pipe(b, new CompressionStream("gzip"));
  const u8 = d => d instanceof ArrayBuffer ? new Uint8Array(d) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : null;
  async function levelInfo(bytes) {
    try {
      let b = u8(bytes); if (!b || !b.length) return {};
      if (b[0] === 0x1f && b[1] === 0x8b) b = await gunzip(b);
      const root = window.FSkins.readNBT(b), data = root.v.get("Data");
      const m = data && data.v instanceof Map ? data.v : root.v;
      const g = k => m.get(k) && m.get(k).v;
      const ver = m.get("Version") && m.get("Version").v instanceof Map && m.get("Version").v.get("Name");
      return {name: g("LevelName") || "", played: Number(g("LastPlayed") || 0), mode: g("GameType"), version: ver ? ver.v : ""};
    } catch (e) { return {}; }
  }
  /* a copy of level.dat with a new world name (for "Keep both") */
  async function renameLevel(bytes, name) {
    let b = u8(bytes), gz = b[0] === 0x1f && b[1] === 0x8b;
    if (gz) b = await gunzip(b);
    const root = window.FSkins.readNBT(b), data = root.v.get("Data"), m = data && data.v instanceof Map ? data.v : root.v;
    m.set("LevelName", {t: 8, v: name});
    let out = window.FSkins.writeNBT(root);
    if (gz) out = await gzip(out);
    return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
  }

  /* ---------- finding worlds ---------- */
  const LIST_RE = /(^|\/)worlds(_list)?\.txt$/;
  /* every world on this site: [{id, db, root, folder, name, label, played, files}] */
  async function list() {
    const out = [];
    for (const name of await dbNames()) {
      if (/resourcePacks$/i.test(name)) continue;
      const db = await openOld(name);
      if (!db) continue;
      try {
        if (!db.objectStoreNames.contains(STORE)) continue;
        const st = db.transaction(STORE).objectStore(STORE);
        const keys = (await req(st.getAllKeys())).map(kstr).filter(k => typeof k === "string");
        const roots = keys.filter(k => k.endsWith("/level.dat")).map(k => k.slice(0, -10))
          .filter((r, i, a) => r && !a.some(o => o !== r && r.startsWith(o + "/")));
        for (const root of roots) {
          const s2 = db.transaction(STORE).objectStore(STORE), lv = await req(s2.get(K(s2, root + "/level.dat")));
          const info = await levelInfo(lv && lv.data);
          const folder = root.split("/").pop();
          out.push({id: name + "|" + root, db: name, root, folder, name: info.name || folder, version: info.version || "",
            label: label(name), played: info.played || 0, files: keys.filter(k => k.startsWith(root + "/")).length});
        }
      } catch (e) { console.warn("[worlds]", name, e); }
      finally { db.close(); }
    }
    return out.sort((a, b) => b.played - a.played);
  }

  /* ---------- packing ---------- */
  async function pack(w) {
    const db = await openOld(w.db);
    if (!db) throw new Error("That world isn't on this device any more.");
    let recs, all, lists = [];
    try {
      const st = db.transaction(STORE).objectStore(STORE);
      recs = await req(st.getAll(under(st, w.root)));
      const self = await req(st.get(K(st, w.root)));          /* Beta keeps a record for the folder itself */
      if (self) recs.unshift(self);
      all = (await req(db.transaction(STORE).objectStore(STORE).getAllKeys())).map(kstr);
      for (const k of all) if (typeof k === "string" && LIST_RE.test(k)) {
        const s3 = db.transaction(STORE).objectStore(STORE), r = await req(s3.get(K(s3, k)));
        const t = r && u8(r.data) ? new TextDecoder().decode(u8(r.data)) : "";
        if (t.split(/\r?\n/).includes(w.folder)) lists.push(k);
      }
    } finally { db.close(); }
    if (!recs.length) throw new Error("That world is empty.");
    const files = [], parts = [];
    let size = 0;
    for (const r of recs) {
      const b = u8(r.data), rest = Object.assign({}, r);
      if (b) { delete rest.data; parts.push(b); size += b.length; }
      files.push({r: rest, n: b ? b.length : -1});
    }
    const meta = {v: 1, db: w.db, store: STORE, root: w.root, folder: w.folder, name: w.name, version: w.version || "", label: w.label,
      at: Date.now(), played: w.played || 0, site: location.host, size, lists, files};
    const mj = new TextEncoder().encode(JSON.stringify(meta));
    const head = new Uint8Array(9); head.set(MAGIC); head[4] = 1; new DataView(head.buffer).setUint32(5, mj.length);
    const blob = new Blob([head, mj, ...parts]);
    const gz = await new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob();
    return {blob: gz, meta: Object.assign({}, meta, {files: undefined, count: files.length, packed: gz.size})};
  }
  async function unpack(blob) {
    let b = new Uint8Array(await blob.arrayBuffer());
    if (b[0] === 0x1f && b[1] === 0x8b) b = await gunzip(b);
    if (MAGIC.some((x, i) => b[i] !== x)) throw new Error("That isn't a Nesyx Launcher world backup.");
    const n = new DataView(b.buffer, b.byteOffset).getUint32(5);
    const meta = JSON.parse(new TextDecoder().decode(b.subarray(9, 9 + n)));
    let p = 9 + n;
    const recs = meta.files.map(f => {
      const r = Object.assign({}, f.r);
      if (f.n >= 0) { r.data = b.slice(p, p + f.n).buffer; p += f.n; }
      return r;
    });
    return {meta, recs};
  }
  /* is there already a world in that place on this device? */
  async function exists(meta) {
    const db = await openOld(meta.db);
    if (!db) return false;
    try { if (!db.objectStoreNames.contains(STORE)) return false; const st = db.transaction(STORE).objectStore(STORE); return !!(await req(st.get(K(st, meta.root + "/level.dat")))); }
    finally { db.close(); }
  }
  /* puts a world back. how: "replace" (wipes the world in that folder first) or "copy" (a new folder, " (restored)" name) */
  async function restore(pk, how) {
    let {meta, recs} = pk, root = meta.root, folder = meta.folder;
    const db = await openForWrite(meta.db);
    try {
      if (how === "copy") {
        const keys = new Set((await req(db.transaction(STORE).objectStore(STORE).getAllKeys())).map(kstr).filter(k => typeof k === "string"));
        const parent = root.slice(0, root.length - folder.length), base = folder.replace(/ \(\d+\)$/, "");
        let i = 2; while (keys.has(parent + base + " (" + i + ")/level.dat") || keys.has(parent + base + " (" + i + ")")) i++;
        folder = base + " (" + i + ")";
        const nr = parent + folder;
        recs = await Promise.all(recs.map(async r => {
          const c = Object.assign({}, r, {path: r.path === root ? nr : nr + r.path.slice(root.length)});
          if (c.path === nr + "/level.dat" && r.data) { try { c.data = await renameLevel(r.data, (meta.name || meta.folder).replace(/ \(restored\)$/, "") + " (restored)"); } catch (e) {} }
          return c;
        }));
        root = nr;
      }
      const tx = db.transaction(STORE, "readwrite"), st = tx.objectStore(STORE);
      if (how !== "copy") st.delete(under(st, root));
      for (const r of recs) st.put(r);
      /* 1.8.8-style list of world folders: add this one if it isn't there */
      const lists = meta.lists && meta.lists.length ? meta.lists : (/^worlds\/[^/]+$/.test(meta.root) ? ["worlds_list.txt"] : []);
      for (const k of lists) {
        const r = await req(st.get(K(st, k)));
        const t = r && u8(r.data) ? new TextDecoder().decode(u8(r.data)) : "";
        const lines = t.split(/\r?\n/).filter(Boolean);
        if (!lines.includes(folder)) { lines.push(folder); st.put(Object.assign({}, r || {path: k}, {data: new TextEncoder().encode(lines.join("\n")).buffer})); }
      }
      await done(tx);
    } finally { db.close(); }
    return {root, folder};
  }

  const size = n => n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
  window.FWorlds = {list, pack, unpack, exists, restore, label, size};
})();
