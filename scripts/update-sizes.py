"""Writes js/client-sizes.js after adding or replacing a client in clients/:
    python3 scripts/update-sizes.py

- CLIENT_SIZES: bytes of each hosted game page, for the loading screen's progress bar.
- CLIENT_JOIN: the pages that read ?joinServer= (they have the /*feather-join*/ snippet), for the Servers page's Join.
- CLIENT_FILES: for clients made of several files (a folder with more than index.html), the list of
  files, so "Download offline" can zip them up in the browser. Single-file clients download as-is.
"""
import json, pathlib, re

# Clients hosted on the second site (eaglercraftlaunchers/featherlauncher-clientextras), which this script
# can't see. Size of each index.html (plus its asset parts, which the loading screen downloads too), plus the parts its game assets are split into (offline.js joins them back
# into one HTML file). Update these when a client there changes.
EXTRAS = "https://eaglercraftlaunchers.github.io/featherlauncher-clientextras/"
REMOTE = {
    EXTRAS + "1.20.6-wasm/index.html": {"join": True, "size": 55586111},
    EXTRAS + "enhanced-1.14.4-wasm/index.html": {"join": True, "size": 91156584},
    EXTRAS + "modpack-1.14.4-wasm/index.html": {"join": True, "size": 19922 + 146956719, "epw": ["assets.epw.0", "assets.epw.1"]},
    EXTRAS + "festivecraft-1.8.8-wasm/index.html": {"join": True, "size": 15070455 + 114327204, "epw": ["assets.epw.0", "assets.epw.1"]},
    EXTRAS + "chromium-26.2/Chromium%20Launcher.html": {"size": 2394677, "files": {"zip": [
        "Chromium Launcher.html",
        {"name": "Chromium-Client-vanilla.html", "parts": [f"Chromium-Client-vanilla.html.{k}" for k in range(5)]},
        {"name": "Chromium-Client-shaders.html", "parts": [f"Chromium-Client-shaders.html.{k}" for k in range(4)]},
        "chromium-packs.js", "presets-info.js", "READ ME.txt"]}},
    EXTRAS + "chromium-26.2/Chromium-Client-vanilla.html": {"join": True, "size": 2515, "files": {"parts": [f"Chromium-Client-vanilla.html.{k}" for k in range(5)]}},
    EXTRAS + "chromium-26.2/Chromium-Client-shaders.html": {"join": True, "size": 2481, "files": {"parts": [f"Chromium-Client-shaders.html.{k}" for k in range(4)]}},
}

# Eaglercraft Official Modpacks, played from the Beacon Launcher repo on GitHub (window.MODPACKS in js/clients.js).
MODPACKS = "https://raw.githubusercontent.com/BeaconLauncher/BeaconLauncher.github.io/b6ee4b09a233fa46d6ea21c7f105f6c0fbc60893/mc/modpacks/"
for _name, _size in {
    "ultimate-wasm": 61200294, "ultimate": 77243682, "explore-wasm": 54620230, "explore": 66981178,
    "tech-wasm": 37343222, "tech": 47049290, "magic-wasm": 39667510, "magic": 48280566,
    "skyfactory-wasm": 34832446, "skyfactory": 43096678, "lite-wasm": 33846994, "lite": 41595062,
    "vanilla-wasm": 12347366, "vanilla": 14850470}.items():
    REMOTE[MODPACKS + _name + "/index.html"] = {"size": _size}

# Older versions on the third and fourth sites (eaglercraftlaunchers/featherlauncher-versions1 = WASM, versions2 = JS;
# window.VERSIONS1 / VERSIONS2 in js/clients.js): folder -> (size of its index.html, has the join snippet)
VERSIONS1 = "https://eaglercraftlaunchers.github.io/featherlauncher-versions1/"
VERSIONS2 = "https://eaglercraftlaunchers.github.io/featherlauncher-versions2/"
for _site, _builds in ((VERSIONS1, {"26.4-wasm": (81970241, True), "eaglerforge-1.12.2-wasm": (26857244, True), "lunar-26.2": (45262706, False), "dawn-26.2": (70478939, False), "solix-1.14.4-wasm": (38780936, True), "updraft-1.14.4-wasm": (50154646, True), "1.0-wasm-offline": (23719604, True), "1.13.2-wasm": (46508946, True), "1.14.4-wasm": (36010201, True), "1.15.2-wasm": (41015636, True), "1.19.4-wasm": (72011772, True), "1.2.3-wasm": (20458773, True), "1.2.5-wasm": (20482912, True), "1.3.2-wasm": (20283920, True), "1.4.7-wasm": (33863938, True), "1.7.10-wasm": (10428969, True), "1.9.4-wasm": (14065886, True), "26.1.2-wasm": (12980148, False), "a1.0.16_02-wasm": (17490152, True), "a1.2.6-wasm": (18737886, True), "b1.8.1-wasm": (18588728, True), "b1.9-wasm": (20318431, True), "c0.0.11a-wasm": (813533, True), "c0.0.12a_03-wasm": (824721, True), "c0.0.13a_03-wasm": (835161, True), "c0.0.14a_08-wasm": (864065, True), "c0.0.15a-wasm": (883544, True), "c0.0.16a_02-wasm": (887772, True), "c0.0.17a-wasm": (892434, True), "c0.0.18a_02-wasm": (897196, True), "c0.0.19a_06-wasm": (907700, True), "c0.0.20a_02-wasm": (917627, True), "c0.0.21a-wasm": (918514, True), "c0.0.22a_05-wasm": (8568533, True), "c0.0.23a_01-wasm": (8586838, True), "c0.0.24a_03-wasm": (8608935, True), "c0.0.25a_05-wasm": (8614837, True), "indev-20100214-wasm": (18217220, True), "indev-20100219-wasm": (18168763, True), "indev-20100223-wasm": (18225728, True), "rd-131655-wasm": (788177, True), "rd-132211-wasm-offline": (942929, True), "rd-132328-wasm-offline": (949969, True), "rd-160052-wasm": (804473, True), "rd-161348-wasm": (808425, True)}), (VERSIONS2, {"efi-1.12.2": (20782250, True), "efi-1.8.8": (11765617, True), "larp-1.12.2": (21584583, True), "larp-1.14.4": (37738193, True), "shadownetwork-1.12.2": (41960574, True), "eaglet-1.8.8": (2777352, True), "astra-1.8.8-wasm": (50763239, True), "aura-1.12.2": (34673531, True), "stratus-1.12.2": (26082766, True), "kozmo-1.12.2": (46825335, True), "myven-1.8.8": (71356941, True), "precision-1.8.8": (28883574, True), "huzzium-1.8.8": (13109713, True), "eclipse-1.8.8": (18390618, True), "aero-1.12.2": (22147051, True), "1.0-offline": (27428971, True), "1.1": (3632217, True), "1.15.2": (38699114, True), "1.16.5": (39966220, True), "1.19.4": (48245965, True), "1.2.3": (19051226, True), "1.4.7": (32665847, True), "1.6.4-offline": (30058601, False), "1.9.4": (17838920, False), "a1.0.1_01": (675221, True), "a1.0.4": (677332, True), "a1.0.6_03": (29669950, True), "a1.2.6-offline": (8643625, False), "b1.0.2": (1767135, True), "b1.1-offline": (24413936, False), "b1.6.4": (19159808, True), "b1.8.1": (17544198, True), "b1.9": (18839610, True), "c0.30-offline": (3749490, False), "indev-20100214": (17537354, True), "rd-132211-offline": (986103, True), "rd-132328-offline": (996367, True)})):
    for _name, (_size, _join) in _builds.items():
        REMOTE[_site + _name + "/index.html"] = {"size": _size, "join": _join}

# OneClient 26.2 on the versions1 site: a 140 MB page stored in parts/ (made by scripts/split-big-client.py)
REMOTE[VERSIONS1 + "oneclient-26.2/index.html"] = {"size": 146402802, "files": {"parts": [f"parts/oneclient-{k}.txt" for k in range(5)]}}
# Aero 1.21.1: a gzipped page in 3 parts (scripts/split-big-client-gz.py); the loading screen counts the small index.html only
REMOTE[VERSIONS2 + "aero-1.21.1/index.html"] = {"size": 3372 + 109631068, "files": {"parts": [f"aero-{k}.bin" for k in range(3)], "gz": True}}

root = pathlib.Path(__file__).resolve().parent.parent
clients = (root / "js" / "clients.js").read_text()
sizes, files, join = {}, {}, []
for local in sorted(set(re.findall(r'local:"(clients/[^"]+)"', clients))):
    f = root / local
    if not f.is_file():
        continue
    sizes[local] = f.stat().st_size
    if b"/*feather-join*/" in f.read_bytes():
        join.append(local)
    others = sorted(p.relative_to(f.parent).as_posix() for p in f.parent.rglob("*") if p.is_file() and p.name != "README.md")
    if others != [f.name]:
        files[local] = others
for local, r in REMOTE.items():
    sizes[local] = r["size"]
    if r.get("join"):
        join.append(local)
    if "epw" in r:
        files[local] = {"epw": r["epw"]}
    if "files" in r:
        files[local] = r["files"]
(root / "js" / "client-sizes.js").write_text(
    "/* Made by scripts/update-sizes.py. Sizes are for the loading screen; file lists are for offline downloads; CLIENT_JOIN lists pages that can join a server. */\n"
    "window.CLIENT_SIZES = " + json.dumps(sizes, indent=1) + ";\n"
    "window.CLIENT_FILES = " + json.dumps(files, indent=1) + ";\n"
    "window.CLIENT_JOIN = " + json.dumps(sorted(join), indent=1) + ";\n")
print(len(sizes), "clients,", len(files), "multi-file")
