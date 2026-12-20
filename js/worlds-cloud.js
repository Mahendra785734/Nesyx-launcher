/* Nesyx Launcher cloud world backups: keeps packed worlds (js/worlds.js) in the player's own Google Drive,
   in the hidden app folder ("appDataFolder"). Only this site can see that folder; it can't see any other
   Drive file, and the player can remove it in Drive > Settings > Manage apps. Backups use the player's own
   Drive space (15 GB free per Google account), nothing in the Firebase project.

   Needs, once, in the Google Cloud project behind js/account-config.js:
   - Google Drive API turned on (APIs & Services > Library > Google Drive API > Enable)
   - the scope https://www.googleapis.com/auth/drive.appdata added on the OAuth consent screen (Data access)
   The access token comes from window.EAG_ACCOUNT.googleToken (js/account.js). */
(function () {
  if (window.FCloud) return;
  const SCOPE = "https://www.googleapis.com/auth/drive.appdata";
  const API = "https://www.googleapis.com/drive/v3/files", UP = "https://www.googleapis.com/upload/drive/v3/files";
  const KEEP = 5; /* backups kept per world; older ones are removed after a new one is made */
  const acct = () => window.EAG_ACCOUNT;
  /* call straight from a click: the first time (and about once an hour) Google asks in a small window */
  const token = () => { const a = acct(); return a && a.googleToken ? a.googleToken(SCOPE) : Promise.reject(new Error("Sign in first.")); };

  async function why(r) {
    let j = null; try { j = await r.json(); } catch (e) {}
    const er = j && j.error, reason = er && er.errors && er.errors[0] && er.errors[0].reason || (er && er.status) || "";
    if (r.status === 401) { acct().dropToken(SCOPE); return Object.assign(new Error("Google sign-in expired. Click again to continue."), {code: "expired"}); }
    if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason) || /has not been used|is disabled/i.test(er && er.message || ""))
      return Object.assign(new Error("Cloud backups aren't switched on for this site yet (the Google Drive API is off)."), {code: "api-off"});
    if (/insufficient|PERMISSION_DENIED/i.test(reason) || r.status === 403 && /scope/i.test(er && er.message || "")) {
      acct().dropToken(SCOPE);
      return Object.assign(new Error("Nesyx Launcher wasn't allowed to use its Drive folder. Try again and tick the Google Drive box."), {code: "no-scope"});
    }
    if (/storageQuotaExceeded/i.test(reason)) return Object.assign(new Error("Your Google Drive is full."), {code: "full"});
    return Object.assign(new Error("Google Drive said: " + (er && er.message || "HTTP " + r.status)), {code: "http-" + r.status});
  }
  async function call(tok, url, opt) {
    const r = await fetch(url, Object.assign({}, opt, {headers: Object.assign({Authorization: "Bearer " + tok}, opt && opt.headers)}));
    if (!r.ok) throw await why(r);
    return r;
  }
  const metaOf = f => { let m = {}; try { m = JSON.parse(f.description || "{}"); } catch (e) {} return Object.assign(m, {id: f.id, bytes: +f.size || 0, created: Date.parse(f.createdTime) || m.at || 0}); };

  /* every backup, newest first: [{id, name, folder, label, db, root, at, size, bytes, ...}] */
  async function list(tok) {
    tok = tok || await token();
    const out = [];
    let page = "";
    do {
      const q = new URLSearchParams({spaces: "appDataFolder", pageSize: "1000", orderBy: "createdTime desc", fields: "nextPageToken,files(id,name,size,createdTime,description)"});
      if (page) q.set("pageToken", page);
      const j = await (await call(tok, API + "?" + q)).json();
      (j.files || []).filter(f => /\.flworld$/.test(f.name)).forEach(f => out.push(metaOf(f)));
      page = j.nextPageToken || "";
    } while (page);
    return out.sort((a, b) => b.created - a.created);
  }
  /* uploads one packed world ({blob, meta} from FWorlds.pack); onProgress(0..1) */
  async function upload(pk, onProgress, tok) {
    tok = tok || await token();
    const m = pk.meta, desc = JSON.stringify({v: 1, name: m.name, folder: m.folder, label: m.label, db: m.db, root: m.root, version: m.version, at: m.at, played: m.played, site: m.site, size: m.size, count: m.count});
    const start = await call(tok, UP + "?uploadType=resumable&fields=id", {method: "POST",
      headers: {"Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/octet-stream", "X-Upload-Content-Length": String(pk.blob.size)},
      body: JSON.stringify({name: (m.folder || "world").replace(/[\\/]/g, "_") + ".flworld", parents: ["appDataFolder"], mimeType: "application/octet-stream", description: desc})});
    const loc = start.headers.get("Location");
    if (!loc) throw new Error("Google Drive didn't start the upload.");
    /* XHR for upload progress */
    const id = await new Promise((ok, no) => {
      const x = new XMLHttpRequest();
      x.open("PUT", loc);
      x.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = () => { if (x.status >= 200 && x.status < 300) { try { ok(JSON.parse(x.responseText).id); } catch (e) { ok(""); } } else no(new Error("Upload failed (HTTP " + x.status + ")")); };
      x.onerror = () => no(new Error("Upload failed. Check your internet and try again."));
      x.send(pk.blob);
    });
    /* keep the newest KEEP backups of this world */
    try {
      const mine = (await list(tok)).filter(b => b.db === m.db && b.root === m.root);
      for (const old of mine.slice(KEEP)) await remove(old.id, tok);
    } catch (e) { console.warn("[cloud] cleanup", e); }
    return id;
  }
  async function download(id, onProgress, tok) {
    tok = tok || await token();
    const r = await call(tok, API + "/" + encodeURIComponent(id) + "?alt=media");
    const total = +r.headers.get("Content-Length") || 0;
    if (!r.body || !total || !onProgress) return r.blob();
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress(got / total); }
    return new Blob(parts);
  }
  async function remove(id, tok) {
    tok = tok || await token();
    await call(tok, API + "/" + encodeURIComponent(id), {method: "DELETE"});
  }
  window.FCloud = {SCOPE, KEEP, token, list, upload, download, remove};
})();
