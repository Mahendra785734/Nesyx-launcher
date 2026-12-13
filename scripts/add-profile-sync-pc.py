"""Gives a Precision-style 1.8.8 client the username set in FeatherLauncher.

Most 1.8.8 clients read the profile js/skins.js writes ("_eaglercraftX.p"). Precision Client instead keeps
several profiles of its own in "_eaglercraftX.pc" (base64 of gzipped NBT):
    {active: "<id>", version: 2, profiles: [{id, name, pskin, cskin, pcape, ccape, type}, ...]}
and never reads ".p". Its custom skins aren't in that record, so only the username can be handed over.

This adds a small script (marked /*feather-profile-pc*/) right after window.eaglercraftXOpts that, before
the game starts, writes localStorage "eag.name" into the active profile's name (or creates the record
with one profile). It only writes when the launcher name changed since last time (featherapp.namePC),
so a name typed inside the game stays until the launcher name changes again.

    python3 scripts/add-profile-sync-pc.py path/to/client/index.html [...]
"""
import sys

MARK = b"/*feather-profile-pc*/"
SNIPPET = b"""
		// Feather Launcher: use the launcher's username in this client (see scripts/add-profile-sync-pc.py).
		""" + MARK + br""" (function () {
			var name = "", KEY = "featherapp.namePC";
			try { name = (localStorage.getItem("eag.name") || "").trim().replace(/[^A-Za-z0-9_]/g, "_").slice(0, 16); if (!name || localStorage.getItem(KEY) === name) return; } catch (e) { return; }
			var LS = (window.eaglercraftXOpts && window.eaglercraftXOpts.localStorageNamespace || "_eaglercraftX") + ".pc";
			function pipe(b, s) { return new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer().then(function (a) { return new Uint8Array(a); }); }
			function read(b) {
				var dv = new DataView(b.buffer, b.byteOffset, b.byteLength), p = 0;
				function str() { var n = dv.getUint16(p); p += 2; var s = new TextDecoder().decode(b.subarray(p, p + n)); p += n; return s; }
				function val(t) {
					var v, n, i;
					switch (t) {
						case 1: return { t: t, v: dv.getInt8(p++) };
						case 2: v = dv.getInt16(p); p += 2; return { t: t, v: v };
						case 3: v = dv.getInt32(p); p += 4; return { t: t, v: v };
						case 4: v = dv.getBigInt64(p); p += 8; return { t: t, v: v };
						case 5: v = dv.getFloat32(p); p += 4; return { t: t, v: v };
						case 6: v = dv.getFloat64(p); p += 8; return { t: t, v: v };
						case 7: n = dv.getInt32(p); p += 4; v = b.slice(p, p + n); p += n; return { t: t, v: v };
						case 8: return { t: t, v: str() };
						case 9: { var et = dv.getInt8(p++); n = dv.getInt32(p); p += 4; v = []; for (i = 0; i < n; i++) v.push(val(et)); return { t: t, et: et, v: v }; }
						case 10: { v = []; for (;;) { var ct = dv.getInt8(p++); if (ct === 0) break; var k = str(); v.push([k, val(ct)]); } return { t: t, v: v }; }
						case 11: n = dv.getInt32(p); p += 4; v = []; for (i = 0; i < n; i++, p += 4) v.push(dv.getInt32(p)); return { t: t, v: v };
						case 12: n = dv.getInt32(p); p += 4; v = []; for (i = 0; i < n; i++, p += 8) v.push(dv.getBigInt64(p)); return { t: t, v: v };
						default: throw new Error("NBT " + t);
					}
				}
				var t = dv.getInt8(p++); str(); return val(t);
			}
			function write(root) {
				var out = [], te = new TextEncoder();
				function u8(x) { out.push(x & 255); }
				function n(sz, f) { var a = new DataView(new ArrayBuffer(sz)); f(a); for (var i = 0; i < sz; i++) out.push(a.getUint8(i)); }
				function str(s) { var e = te.encode(s); n(2, function (a) { a.setUint16(0, e.length); }); for (var i = 0; i < e.length; i++) out.push(e[i]); }
				function val(x) {
					switch (x.t) {
						case 1: u8(x.v); break;
						case 2: n(2, function (a) { a.setInt16(0, x.v); }); break;
						case 3: n(4, function (a) { a.setInt32(0, x.v); }); break;
						case 4: n(8, function (a) { a.setBigInt64(0, x.v); }); break;
						case 5: n(4, function (a) { a.setFloat32(0, x.v); }); break;
						case 6: n(8, function (a) { a.setFloat64(0, x.v); }); break;
						case 7: n(4, function (a) { a.setInt32(0, x.v.length); }); for (var i = 0; i < x.v.length; i++) out.push(x.v[i]); break;
						case 8: str(x.v); break;
						case 9: u8(x.et); n(4, function (a) { a.setInt32(0, x.v.length); }); x.v.forEach(val); break;
						case 10: x.v.forEach(function (e) { u8(e[1].t); str(e[0]); val(e[1]); }); u8(0); break;
						case 11: n(4, function (a) { a.setInt32(0, x.v.length); }); x.v.forEach(function (y) { n(4, function (a) { a.setInt32(0, y); }); }); break;
						case 12: n(4, function (a) { a.setInt32(0, x.v.length); }); x.v.forEach(function (y) { n(8, function (a) { a.setBigInt64(0, y); }); }); break;
					}
				}
				u8(10); str(""); val(root); return new Uint8Array(out);
			}
			function get(c, k) { for (var i = 0; i < c.v.length; i++) if (c.v[i][0] === k) return c.v[i][1]; return null; }
			function set(c, k, x) { for (var i = 0; i < c.v.length; i++) if (c.v[i][0] === k) { c.v[i][1] = x; return; } c.v.push([k, x]); }
			var done = (async function () {
				var s = localStorage.getItem(LS), root = null;
				if (s) {
					var b = Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); });
					if (b[0] === 0x1f && b[1] === 0x8b) b = await pipe(b, new DecompressionStream("gzip"));
					root = read(b);
				}
				var list = root && get(root, "profiles");
				if (!root || !list || list.t !== 9 || !list.v.length) {
					root = { t: 10, v: [["active", { t: 8, v: "0" }], ["version", { t: 3, v: 2 }], ["profiles", { t: 9, et: 10, v: [{ t: 10, v: [
						["cskin", { t: 3, v: -1 }], ["pcape", { t: 3, v: 0 }], ["ccape", { t: 3, v: -1 }], ["type", { t: 1, v: 0 }],
						["name", { t: 8, v: name }], ["id", { t: 8, v: "0" }], ["pskin", { t: 3, v: 0 }]] }] }]] };
				} else {
					var act = get(root, "active"), prof = list.v[0];
					list.v.forEach(function (pr) { var id = get(pr, "id"); if (act && id && id.v === act.v) prof = pr; });
					set(prof, "name", { t: 8, v: name });
				}
				var z = await pipe(write(root), new CompressionStream("gzip")), bin = "";
				for (var i = 0; i < z.length; i++) bin += String.fromCharCode(z[i]);
				localStorage.setItem(LS, btoa(bin));
				localStorage.setItem(KEY, name);
			})().catch(function (e) { try { console.warn("[feather] profile", e); } catch (x) {} });
			// hold the game's start until the name is written
			document.addEventListener("DOMContentLoaded", function () {
				var m = window.main;
				if (typeof m !== "function") return;
				window.main = function () { var a = arguments; return done.then(function () { return m.apply(window, a); }); };
			});
		})();
"""

for path in sys.argv[1:]:
    with open(path, "rb") as f:
        data = f.read()
    if MARK in data:
        print(f"{path}: already done")
        continue
    i = data.find(b"window.eaglercraftXOpts = {")
    end = data.find(b"};", i) + 2 if i >= 0 else -1
    if end < 2:
        print(f"{path}: no eaglercraftXOpts found, skipped", file=sys.stderr)
        continue
    with open(path, "wb") as f:
        f.write(data[:end] + SNIPPET + data[end:])
    print(f"{path}: added")
