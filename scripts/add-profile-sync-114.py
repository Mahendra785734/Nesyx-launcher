"""Gives an EaglercraftX 1.14.4 client the username set in FeatherLauncher.

1.8.8 / 1.12.2 / 26.x clients keep their profile in localStorage ("<ns>.p"), which js/skins.js updates.
EaglercraftX 1.14.4 clients don't: they keep the username and the chosen preset skin as lines of
run/options.txt in the IndexedDB file system "_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_resourcePacks"
(store "filesystem", key ["path"]). They also never save custom skins anywhere, so a skin picked on the
Skins page can't be handed to them; only the username can.

This adds a small script (marked /*feather-profile114*/) right after window.eaglercraftXOpts that, before the
game starts, writes localStorage "eag.name" into eaglerProfileName in that options.txt. It only writes when the
launcher name changed since the last time (featherapp.name114), so a name typed inside the game stays until
the launcher name changes again.

    python3 scripts/add-profile-sync-114.py path/to/client/index.html [...]
"""
import sys

MARK = b"/*feather-profile114*/"
SNIPPET = b"""
		// Feather Launcher: use the launcher's username in this 1.14.4 client (see scripts/add-profile-sync-114.py).
		""" + MARK + b""" (function () {
			var name = "", KEY = "featherapp.name114";
			try { name = (localStorage.getItem("eag.name") || "").trim().replace(/[^A-Za-z0-9_]/g, "_").slice(0, 16); if (!name || localStorage.getItem(KEY) === name) return; } catch (e) { return; }
			var done = new Promise(function (ok) {
				try {
					var q = indexedDB.open("_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_resourcePacks", 1);
					q.onupgradeneeded = function () { q.result.createObjectStore("filesystem", { keyPath: ["path"] }); };
					q.onerror = q.onblocked = function () { ok(); };
					q.onsuccess = function () {
						var db = q.result, tx;
						try { tx = db.transaction("filesystem", "readwrite"); } catch (e) { db.close(); ok(); return; }
						var st = tx.objectStore("filesystem"), g = st.get(["run/options.txt"]);
						g.onsuccess = function () {
							var t = g.result && g.result.data ? new TextDecoder().decode(new Uint8Array(g.result.data)) : "";
							var set = { eaglerProfileName: name, hideDefaultUsernameWarning: "true" }, seen = {};
							var lines = t.split("\\n").filter(function (l) { return l.length; }).map(function (l) {
								var k = l.slice(0, l.indexOf(":"));
								if (set.hasOwnProperty(k)) { seen[k] = 1; return k + ":" + set[k]; }
								return l;
							});
							for (var k in set) if (!seen[k]) lines.push(k + ":" + set[k]);
							st.put({ path: "run/options.txt", data: new TextEncoder().encode(lines.join("\\n") + "\\n").buffer });
						};
						tx.oncomplete = function () { db.close(); try { localStorage.setItem(KEY, name); } catch (e) {} ok(); };
						tx.onerror = tx.onabort = function () { db.close(); ok(); };
					};
				} catch (e) { ok(); }
			});
			// hold the game's start until the name is written (the launch countdown calls main())
			document.addEventListener("DOMContentLoaded", function () {
				var m = window.main;
				if (typeof m !== "function") return;
				window.main = function () { var a = arguments; done.then(function () { m.apply(window, a); }); };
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
