/* Google sign-in + settings sync (Firebase Auth and Firestore), loaded by launcher.js on every page.
   Signed out, nothing changes: settings stay in this browser's localStorage.
   Signed in, every "eag.*" setting is copied to the account (one Firestore document per person,
   users/<uid>) and copied back on any other device where the same Google account signs in. */
import cfg from "./account-config.js?v=13";

const SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
const PREFIX = "eag.";                     /* only launcher settings are synced */
const DIRTY = "eagsync.dirty", STAMP = "eagsync.stamp", UID = "eagsync.uid";
const ls = localStorage, raw = {set: Storage.prototype.setItem, del: Storage.prototype.removeItem};
const L = window.L;
const acct = window.EAG_ACCOUNT = {ready: false, user: null, enabled: !!cfg, signIn() {}, signOut() {}};
const emit = () => document.dispatchEvent(new CustomEvent("eag-account", {detail: acct}));
/* the result of the last sign-in try, shown as a message on screen. It's kept in sessionStorage
   so it still shows if the page reloads to load the account's settings. */
const WHY = {
  "auth/popup-blocked": "your browser blocked the sign-in window. Allow pop-ups for this site and try again.",
  "auth/network-request-failed": "couldn't reach Google. Check your internet, or turn off your ad blocker for this site.",
  "auth/unauthorized-domain": "this website isn't allowed to use sign-in yet.",
  "auth/internal-error": "something went wrong at Google. Try again, or turn off your ad blocker for this site.",
  "auth/web-storage-unsupported": "your browser is blocking cookies for this site. Allow them and try again.",
  "auth/user-disabled": "this account has been turned off."
};
function result(ok, text) {
  acct.result = {ok, text};
  try { sessionStorage.setItem("eagsync.result", JSON.stringify(acct.result)); } catch (e) {}
}
function showResult() {
  let r = null; try { r = JSON.parse(sessionStorage.getItem("eagsync.result") || "null"); sessionStorage.removeItem("eagsync.result"); } catch (e) {}
  if (!r) return;
  acct.result = r;
  if (L) L.toast((r.ok ? "✓ " : "✗ ") + r.text);
}

if (!cfg) { acct.ready = true; emit(); }
else start().catch(e => {
  console.warn("[account]", e); acct.ready = true; acct.error = String(e && e.message || e);
  acct.result = {ok: false, text: "Sign-in couldn't load. If you use an ad blocker, turn it off for this site and reload."}; emit();
});

async function start() {
  const [{initializeApp}, A] = await Promise.all(["app", "auth"].map(m => import(SDK + "firebase-" + m + ".js")));
  /* On sites listed in sameSiteAuth (Cloudflare, Vercel), Google sign-in goes through this site's own /__/auth/
     (functions/[[path]].js or vercel.json passes it on to Firebase), so it still works when the browser blocks third-party cookies. */
  const conf = Object.assign({}, cfg);
  if ((cfg.sameSiteAuth || []).includes(location.hostname)) conf.authDomain = location.host;
  const app = initializeApp(conf), auth = A.getAuth(app);
  /* for the Friends feature (js/friends.js): a fresh sign-in token for Firestore calls */
  acct.token = () => auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve(null);
  /* Google Analytics (page views), only if the config has a measurementId */
  if (cfg.measurementId) import(SDK + "firebase-analytics.js").then(G => G.getAnalytics(app)).catch(e => console.warn("[account] analytics", e));
  /* Firestore through its plain web address (REST) instead of the Firestore library: it's smaller and
     ad blockers / privacy extensions don't block it (some block the library's live connection). */
  const DOC = uid => `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/users/${uid}`;
  async function api(method, uid, body) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(DOC(uid), {method, signal: ctl.signal, headers: {"Authorization": "Bearer " + await auth.currentUser.getIdToken(), "Content-Type": "application/json"}, body: body && JSON.stringify(body)});
      if (r.status === 404) return null;
      if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), {code: r.status === 403 ? "permission-denied" : "http-" + r.status});
      return r.json();
    } catch (e) { if (e.name === "AbortError") throw Object.assign(new Error("timed out"), {code: "timeout"}); throw e; }
    finally { clearTimeout(t); }
  }
  const getCloud = async uid => { const d = await api("GET", uid); if (!d || !d.fields) return null;
    return {settings: d.fields.settings ? d.fields.settings.stringValue : "{}", updated: +(d.fields.updated && (d.fields.updated.integerValue || d.fields.updated.doubleValue) || 0)}; };
  const putCloud = (uid, settings, updated) => api("PATCH", uid, {fields: {settings: {stringValue: settings}, updated: {integerValue: String(updated)}}});

  /* every settings write in this tab marks the device as having changes to upload */
  const mine = k => typeof k === "string" && k.startsWith(PREFIX);
  Storage.prototype.setItem = function (k, v) { raw.set.call(this, k, v); if (this === ls && mine(k)) changed(); };
  Storage.prototype.removeItem = function (k) { raw.del.call(this, k); if (this === ls && mine(k)) changed(); };

  const local = () => { const o = {}; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (mine(k)) o[k] = ls.getItem(k); } return o; };
  let timer = 0;
  function changed() { raw.set.call(ls, DIRTY, "1"); if (acct.user) { clearTimeout(timer); timer = setTimeout(push, 1500); } }
  async function push() {
    if (!acct.user) return;
    const stamp = Date.now();
    try {
      await putCloud(acct.user.uid, JSON.stringify(local()), stamp);
      raw.set.call(ls, STAMP, String(stamp)); raw.del.call(ls, DIRTY);
    } catch (e) { console.warn("[account] upload failed", e); }
  }
  /* copy the account's settings into this browser; returns true if anything changed */
  function apply(settings) {
    let diff = false; const now = local();
    for (const k in now) if (!(k in settings)) { raw.del.call(ls, k); diff = true; }
    for (const k in settings) if (mine(k) && now[k] !== settings[k]) { raw.set.call(ls, k, settings[k]); diff = true; }
    return diff;
  }
  async function sync(user, justSignedIn) {
    const cloud = await getCloud(user.uid);
    const otherAccount = ls.getItem(UID) !== user.uid;
    raw.set.call(ls, UID, user.uid);
    if (!cloud) return push();                                   /* first sign-in ever: this device's settings become the account's */
    const dirty = ls.getItem(DIRTY) && !otherAccount && !justSignedIn;
    if (dirty) return push();                                    /* changes made here since the last upload win */
    if (justSignedIn || otherAccount || +cloud.updated > +(ls.getItem(STAMP) || 0)) {
      let s = {}; try { s = JSON.parse(cloud.settings || "{}"); } catch (e) {}
      raw.set.call(ls, STAMP, String(cloud.updated || 0)); raw.del.call(ls, DIRTY);
      if (apply(s)) { try { if (acct.result) sessionStorage.setItem("eagsync.result", JSON.stringify(acct.result)); } catch (e) {} location.reload(); return "reload"; }   /* reload so every page picks up the account's settings */
    }
  }

  let signingIn = false;
  /* always show Google's account picker, so a different account can be chosen after signing out */
  const provider = () => { const p = new A.GoogleAuthProvider(); p.setCustomParameters({prompt: "select_account"}); return p; };
  const failed = e => { result(false, "Sign-in failed: " + (WHY[e.code] || (e.code || e.message || "unknown error"))); showResult(); emit(); };
  const info = text => { acct.result = {ok: null, text}; emit(); };
  /* plan B: go to Google's page in this tab and come back (works when pop-ups are blocked or closed by an extension) */
  acct.signInRedirect = async () => {
    info("Taking you to Google to sign in...");
    try { sessionStorage.setItem("eagsync.redirect", "1"); } catch (e) {}
    try { await A.signInWithRedirect(auth, provider()); } catch (e) { console.warn("[account] redirect failed", e); failed(e); }
  };
  acct.signIn = async () => {
    if (signingIn) return;
    signingIn = true;
    const t0 = Date.now();
    info("Opening the Google sign-in window... If nothing shows up, check for a blocked pop-up icon in the address bar.");
    const slow = setTimeout(() => { if (signingIn) info("Still waiting for the Google window. If you can't see it, use \"Try another way\" below."); acct.offerRedirect = true; emit(); }, 8000);
    try { await A.signInWithPopup(auth, provider()); }
    catch (e) {
      signingIn = false;
      console.warn("[account] sign-in popup", e.code, e);
      if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") return acct.signInRedirect();
      acct.offerRedirect = true;
      if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request" || e.code === "auth/user-cancelled") {
        /* closed right away = something (a pop-up blocker or extension) closed it, not the player */
        if (Date.now() - t0 < 2500) result(false, "The Google window closed by itself. A pop-up blocker or extension may be closing it. Try \"Try another way\" below.");
        else result(false, "The Google window was closed before signing in. Click Sign in to try again.");
        showResult(); emit();
      } else failed(e);
    } finally { clearTimeout(slow); }
  };
  /* asks first, in a small popup in the launcher's style */
  acct.signOut = () => new Promise(done => {
    document.querySelector(".confirm")?.remove();
    document.body.insertAdjacentHTML("beforeend", `
      <div class="confirm" role="alertdialog" aria-modal="true" aria-labelledby="cfT" aria-describedby="cfD">
        <div class="cbox">
          <h2 id="cfT">Sign out?</h2>
          <p id="cfD">Are you sure you want to sign out? Your profile picture, name and settings are saved to your account and will come back when you sign in again.</p>
          <div class="cbtns"><button class="btn ghost sm" type="button" data-c="no">Cancel</button><button class="btn danger sm" type="button" data-c="yes">Sign out</button></div>
        </div>
      </div>`);
    const box = document.querySelector(".confirm"), prev = document.activeElement;
    const close = yes => { box.remove(); document.removeEventListener("keydown", key); if (prev && prev.focus) prev.focus(); done(yes ? acct.signOutNow() : undefined); };
    const key = e => { if (e.key === "Escape") close(false); };
    document.addEventListener("keydown", key);
    box.addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (b) close(b.dataset.c === "yes"); else if (e.target === box) close(false); });
    box.querySelector('[data-c="no"]').focus();
  });
  /* signing out saves any last changes to the account, then clears this browser back to the defaults
     (default picture, "Player", ...) so the next person doesn't see them. Signing in brings them back. */
  acct.signOutNow = async () => {
    clearTimeout(timer);
    if (ls.getItem(DIRTY)) await push();
    await A.signOut(auth);
    for (const k of Object.keys(local())) raw.del.call(ls, k);
    [DIRTY, STAMP].forEach(k => raw.del.call(ls, k));
    result(true, "Signed out. Your profile and settings were cleared from this browser and are safe in your account.");
    location.reload();
  };

  /* a Google access token for one extra permission (world backups ask for drive.appdata, js/worlds-cloud.js).
     Asks Google in a small window the first time and about once an hour after (Google tokens last an hour).
     Call it straight from a click, so the window isn't blocked. */
  acct.googleToken = scope => {
    const k = "eagsync.tok." + scope, u = auth.currentUser;
    if (!u) return Promise.reject(Object.assign(new Error("Sign in first."), {code: "signed-out"}));
    try { const t = JSON.parse(sessionStorage.getItem(k) || "null"); if (t && t.uid === u.uid && t.exp > Date.now() + 120000) return Promise.resolve(t.tok); } catch (e) {}
    const p = new A.GoogleAuthProvider(); p.addScope(scope);
    if (u.email) p.setCustomParameters({login_hint: u.email});
    return A.reauthenticateWithPopup(u, p).then(r => {
      const c = A.GoogleAuthProvider.credentialFromResult(r);
      if (!c || !c.accessToken) throw Object.assign(new Error("Google didn't give permission."), {code: "no-token"});
      try { sessionStorage.setItem(k, JSON.stringify({tok: c.accessToken, uid: u.uid, exp: Date.now() + 55 * 60000})); } catch (e) {}
      return c.accessToken;
    });
  };
  acct.hasToken = scope => { try { const t = JSON.parse(sessionStorage.getItem("eagsync.tok." + scope) || "null"); return !!(t && auth.currentUser && t.uid === auth.currentUser.uid && t.exp > Date.now() + 120000); } catch (e) { return false; } };
  acct.dropToken = scope => { try { sessionStorage.removeItem("eagsync.tok." + scope); } catch (e) {} };

  let back = false; try { back = sessionStorage.getItem("eagsync.redirect") === "1"; sessionStorage.removeItem("eagsync.redirect"); } catch (e) {}
  if (back) A.getRedirectResult(auth).catch(e => { console.warn("[account] redirect result", e); failed(e); });
  A.onAuthStateChanged(auth, async user => {
    const fresh = signingIn || (back && !!user); signingIn = false;
    if (back && !user) result(false, "You came back from Google but weren't signed in. Your browser is blocking the cookies sign-in needs." + (location.hostname.endsWith("github.io") ? " Try signing in on featherlauncher.vercel.app instead." : ""));
    back = false;
    /* game tabs (launch.html) don't load this file; this flag tells js/friends.js there to sign in quietly */
    try { user ? raw.set.call(ls, "featherfriends.on", user.uid) : raw.del.call(ls, "featherfriends.on"); } catch (e) {}
    acct.user = user ? {uid: user.uid, name: user.displayName || "", email: user.email || "", photo: user.photoURL || ""} : null;
    /* show the signed-in state straight away; settings sync after */
    if (user && fresh) result(true, `Signed in as ${user.displayName || user.email}. Your settings now sync.`);
    acct.ready = true;
    showResult();
    if (L) L.renderUser();
    emit();
    if (user) {
      /* offline (or the connection dropped): play on with the settings saved in this browser, and sync once back online */
      const later = () => addEventListener("online", () => { if (acct.user && acct.user.uid === user.uid) sync(user, fresh).catch(e => console.warn("[account] sync failed", e)); }, {once: true});
      if (navigator.onLine === false) { later(); return; }
      try { await sync(user, fresh); }
      catch (e) {
        console.warn("[account] sync failed", e);
        if (navigator.onLine === false || (e instanceof TypeError && !e.code)) { later(); return; }
        result(false, "You're signed in, but your settings couldn't sync: " + (e.code === "permission-denied" ? "the database rules are blocking it." : e.code === "timeout" ? "it took too long. An extension may be blocking it." : (e.code || e.message)));
        showResult(); emit();
      }
    }
  });
}
