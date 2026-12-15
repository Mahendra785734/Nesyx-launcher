/* Friend chat (friends.html). Uses Firestore through its web address, with the sign-in from js/friends.js.
   Only friends (people who added each other) can chat. Rules are in firestore.rules.

   - chats/<a>_<b>/msgs/<id> = {by, text, t}. <a>_<b> are the two uids, sorted. Only those two can read it.
   - inbox/<uid> = {unread: {<friend uid>: time}}. Sending a message also sets your entry in your friend's inbox,
     in the same write; that's how they see a dot, and it limits sending to one message a second.
   - chatreports/<id> + flags/<chat id>: a report, read by the owner on admin.html. The flag lets the owner read
     that one chat to check the report.
   - bans/<uid>: set on admin.html. A banned person can still read but can't send.

   Every message is cleaned by js/chatfilter.js before it's sent and again when it's shown.

   Cost (Firebase free plan: 50,000 reads and 20,000 writes a day): a message is 2 writes. An open chat checks for
   new messages every 3 seconds while you're chatting, slowing to every 20 seconds when it's quiet, and stops when
   the tab is hidden. A check with nothing new is 1 read. */
(function () {
  if (window.EAG_CHAT) return;
  const F = () => window.EAG_FRIENDS, A = () => F().api, filter = t => window.EAG_CHATFILTER.clean(t);
  const MAX = 300;
  const cidFor = (a, b) => [a, b].sort().join("_");
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), n => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[n % 62]).join("");
  const err = code => Object.assign(new Error(code), {code});

  /* Firestore values, including maps and lists */
  function dec(f){
    if (!f) return undefined;
    if ("mapValue" in f){ const o = {}, m = f.mapValue.fields || {}; for (const k in m) o[k] = dec(m[k]); return o; }
    if ("arrayValue" in f) return (f.arrayValue.values || []).map(dec);
    if ("nullValue" in f) return null;
    if ("booleanValue" in f) return f.booleanValue;
    if ("doubleValue" in f) return +f.doubleValue;
    return A().val(f);
  }
  function enc(v){
    if (v === null || v === undefined) return {nullValue: null};
    if (Array.isArray(v)) return {arrayValue: {values: v.map(enc)}};
    if (typeof v === "number") return Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v};
    if (typeof v === "boolean") return {booleanValue: v};
    if (typeof v === "object"){ const fields = {}; for (const k in v) fields[k] = enc(v[k]); return {mapValue: {fields}}; }
    return {stringValue: String(v)};
  }
  const row = d => { const o = {id: d.name.split("/").pop()}; for (const k in d.fields || {}) o[k] = dec(d.fields[k]); return o; };

  async function me(){ const s = await A().session(); if (!s) throw err("signed-out"); return s; }
  /* newest messages first from Firestore, given back oldest first */
  async function fetchMsgs(s, cid, after, limit){
    const q = {from: [{collectionId: "msgs"}], orderBy: [{field: {fieldPath: "t"}, direction: after ? "ASCENDING" : "DESCENDING"}], limit: limit || 50};
    if (after) q.where = {fieldFilter: {field: {fieldPath: "t"}, op: "GREATER_THAN", value: {timestampValue: new Date(after).toISOString()}}};
    const res = await A().call(s, `${A().base()}/chats/${cid}:runQuery`, "POST", {structuredQuery: q});
    const list = (res || []).filter(r => r.document).map(r => row(r.document));
    return after ? list : list.reverse();
  }

  async function banned(){
    const s = await me();
    try { return !!await A().call(s, A().doc("bans", s.uid), "GET"); } catch (e) { return false; }
  }

  /* open a chat with a friend. onMsgs(list, {added}) is called with the whole list whenever it changes. */
  function open(friend, onMsgs, onError){
    let s = null, cid = "", msgs = [], last = 0, timer = 0, closed = false, quiet = 0, busy = false;
    const known = new Set();
    function add(list){
      const fresh = list.filter(m => !known.has(m.id));
      fresh.forEach(m => known.add(m.id));
      if (!fresh.length) return false;
      msgs = msgs.concat(fresh).sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-200);
      last = Math.max(last, ...fresh.map(m => m.t || 0));
      onMsgs(msgs.map(m => Object.assign({}, m, {mine: m.by === s.uid, shown: filter(m.text).text})), {added: fresh.length});
      return true;
    }
    /* how long to wait: 3s while chatting, slower when nothing happens */
    const wait = () => quiet < 10 ? 3000 : quiet < 30 ? 8000 : 20000;
    async function poll(){
      clearTimeout(timer); if (closed) return;
      if (!document.hidden && !busy){
        busy = true;
        try { if (add(await fetchMsgs(s, cid, last, 50))) quiet = 0; else quiet++; }
        catch (e) { quiet++; if (onError) onError(e); }
        finally { busy = false; }
      }
      if (!closed) timer = setTimeout(poll, wait());
    }
    const vis = () => { if (!document.hidden && !closed){ quiet = 0; poll(); } };
    const ready = (async () => {
      s = await me(); cid = cidFor(s.uid, friend.uid);
      add(await fetchMsgs(s, cid, 0, 50));
      if (!msgs.length) onMsgs([], {added: 0});
      clearUnread(s, friend.uid);
      document.addEventListener("visibilitychange", vis);
      timer = setTimeout(poll, wait());
    })();
    ready.catch(e => { if (onError) onError(e); });
    return {
      ready,
      async send(text){
        await ready;
        const c = filter(String(text || "").trim().slice(0, MAX));
        if (!c.text.trim()) throw err("empty");
        const id = rid(), other = friend.uid, mk = "unread.`" + s.uid + "`";
        await A().commit(s, [
          {update: {name: `${A().base()}/chats/${cid}/msgs/${id}`, fields: {by: A().str(s.uid), text: A().str(c.text)}},
           currentDocument: {exists: false}, updateTransforms: [{fieldPath: "t", setToServerValue: "REQUEST_TIME"}]},
          {update: {name: A().doc("inbox", other), fields: {}}, updateMask: {fieldPaths: []}, updateTransforms: [{fieldPath: mk, setToServerValue: "REQUEST_TIME"}]}
        ]).catch(e => { throw e.code === "permission-denied" ? err("not-allowed") : e; });
        quiet = 0; await poll();
        return c;
      },
      /* the last messages, for a report */
      recent: () => msgs.slice(-30).map(m => ({by: m.by === s.uid ? "reporter" : "reported", text: String(m.text).slice(0, 300), t: m.t || 0})),
      close(){ closed = true; clearTimeout(timer); document.removeEventListener("visibilitychange", vis); if (s) clearUnread(s, friend.uid); }
    };
  }

  /* take a friend's dot off: delete their entry from my inbox */
  function clearUnread(s, uid){
    F().seen(uid);
    A().call(s, `${A().doc("inbox", s.uid)}?updateMask.fieldPaths=${encodeURIComponent("unread.`" + uid + "`")}&currentDocument.exists=true`, "PATCH", {fields: {}}).catch(() => {});
  }

  /* report a friend's messages to the owner (admin.html). Also flags the chat so the owner can read it to check. */
  async function report(friend, reason, note, recent, myName){
    const s = await me(), cid = cidFor(s.uid, friend.uid), id = rid();
    const fields = {by: s.uid, byName: String(myName || "").slice(0, 40), about: friend.uid, aboutName: String(friend.name || "").slice(0, 40), cid,
      reason: String(reason || "").slice(0, 40), note: String(note || "").slice(0, 500), msgs: (recent || []).slice(-30), status: "open"};
    const f = {}; for (const k in fields) f[k] = enc(fields[k]);
    await A().commit(s, [
      {update: {name: A().doc("chatreports", id), fields: f}, currentDocument: {exists: false}, updateTransforms: [{fieldPath: "t", setToServerValue: "REQUEST_TIME"}]},
      {update: {name: A().doc("flags", cid), fields: {}}, updateMask: {fieldPaths: []}, updateTransforms: [{fieldPath: "t", setToServerValue: "REQUEST_TIME"}]}
    ]);
  }

  window.EAG_CHAT = {open, report, banned, cidFor, dec, enc, row, fetchMsgs, MAX};
})();
