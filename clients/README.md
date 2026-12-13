# Game files go here

Put each client in its own folder, then point that build's `local` field in `js/clients.js` at its HTML file.

| Build | Suggested folder | `local` value |
|---|---|---|
| 26.3 | `clients/26.3/` | `clients/26.3/index.html` (added) |
| 26.2 | `clients/26.2/` | `clients/26.2/index.html` (added) |
| 1.21.11 WASM | `clients/1.21.11-wasm/` | `clients/1.21.11-wasm/index.html` (added) |
| 1.21.11 JS | `clients/1.21.11-js/` | `clients/1.21.11-js/index.html` (added) |
| 1.12.2 WASM | `clients/1.12.2-wasm/` | `clients/1.12.2-wasm/index.html` (added) |
| 1.12.2 JS | `clients/1.12.2-js/` | `clients/1.12.2-js/index.html` (added) |
| 1.8.8 WASM | `clients/1.8.8-wasm/` | `clients/1.8.8-wasm/index.html` (added) |
| 1.8.8 JS | `clients/1.8.8-js/` | `clients/1.8.8-js/index.html` (added) |
| 1.5.2 | `clients/1.5.2/` | `clients/1.5.2/index.html` (added) |
| Beta 1.7.3 | `clients/b1.7.3/` | `clients/b1.7.3/index.html` (added) |
| Beta 1.3 | `clients/b1.3/` | `clients/b1.3/index.html` (added) |
| Indev | `clients/indev/` | `clients/indev/index.html` (added) |
| Astra Client 1.8.8 WASM | hosted on featherlauncher-versions2 | `astra-1.8.8-wasm/index.html` (the real Astra 1.8.8; the old copy here was Astra 2) |
| Astra Client 2 1.8.8 WASM | `clients/astra2-1.8.8-wasm/` | `clients/astra2-1.8.8-wasm/index.html` (added) |
| EaglerForge 1.8.8 JS | `clients/eaglerforge/` | `clients/eaglerforge/index.html` (added) |
| Shadow Client 1.8.8 JS | `clients/shadow-1.8.8-js/` | `clients/shadow-1.8.8-js/index.html` (added) |
| Tuff Client 1.12.2 WASM | `clients/tuff-1.12.2-wasm/` | `clients/tuff-1.12.2-wasm/index.html` (added) |
| Tuff Client 1.12.2 Beta WASM | `clients/tuff-beta-1.12.2-wasm/` | `clients/tuff-beta-1.12.2-wasm/index.html` (added) |
| Reflex Client 1.8.8 WASM | `clients/reflex-1.8.8-wasm/` | `clients/reflex-1.8.8-wasm/index.html` (added) |
| Pixel Client 1.12.2 WASM | `clients/pixel-1.12.2-wasm/` | `clients/pixel-1.12.2-wasm/index.html` (added, no auto-join) |
| EB Client 1.14.4 WASM | `clients/eb-1.14.4-wasm/` | `clients/eb-1.14.4-wasm/index.html` (added) |
| EB Client 1.8.8 WASM | `clients/eb-1.8.8-wasm/` | `clients/eb-1.8.8-wasm/index.html` (added) |
| Modern Client 1.12.2 WASM | `clients/modern-1.12.2-wasm/` | `clients/modern-1.12.2-wasm/index.html` (added; multi-file, needs JSPI) |
| Dylan Client 26.3 WASM | `clients/dylan-26.3/` | `clients/dylan-26.3/index.html` (added) |
| Resent Client 1.8.8 WASM | `clients/resent-1.8.8-wasm/` | `clients/resent-1.8.8-wasm/index.html` (added) |
| SolixClient 1.14.4 WASM | on the versions1 site: `solix-1.14.4-wasm/` | `window.VERSIONS1 + "solix-1.14.4-wasm/index.html"` (added) |
| Bedrock (Jon's build) | `clients/bedrock/` | `clients/bedrock/index.html` (added; keep `coi-serviceworker.js` next to it, opens in its own tab, game files load from Jon's server) |

Once `local` is set, every Play button for that build opens `play.html` and runs the game inside the launcher.
Builds with an empty `local` keep linking to eaglercraft.com.

**EaglercraftX 1.14.4 clients** (Solix, Updraft, ...) don't read the profile that js/skins.js writes. Run
`python3 scripts/add-profile-sync-114.py path/to/index.html` on each new one so it starts with the launcher username.
They never save custom skins, so the Skins page skin can't reach them.

**Precision Client** keeps its profiles in `_eaglercraftX.pc` instead of `.p`. Run `python3 scripts/add-profile-sync-pc.py` on clients like it
so they start with the launcher username (their custom skins live elsewhere, so the skin can't follow).

Loading screen: after adding or replacing a client, run `python3 scripts/update-sizes.py` so its loading bar shows real progress.

Auto-join: after adding a version here, run `python3 scripts/add-join-support.py` once. It lets the Servers page's Join button connect the game to the chosen server automatically.

## Clients bigger than 100 MB

GitHub won't store a file over 100 MB. For a bigger game page, run

    python3 scripts/split-big-client.py path/to/Big-Client.html clients/<folder>/

It splits the page into 45 MB parts in `clients/<folder>/parts/` and writes a small page with the same
name that downloads the parts, joins them in the browser and opens the game.

Keep the whole site under 1 GB (the GitHub Pages limit). Chromium Client (about 480 MB) is not hosted
for that reason; its card opens chromiumclient.com instead.

## Offline downloads

Every hosted client gets a "Download offline" button. Single-file clients download their page as-is; clients made of several files are zipped in the browser (file list in `js/client-sizes.js`, made by `scripts/update-sizes.py`).

## Clients on the second site

Big clients live in [eaglercraftlaunchers/featherlauncher-clientextras](https://github.com/eaglercraftlaunchers/featherlauncher-clientextras)
(served at https://eaglercraftlaunchers.github.io/featherlauncher-clientextras/) because this site is close to the 1 GB limit:
EaglercraftX 1.20.6 (WASM, in the Java list), Enhanced Client 1.14.4, Modpack Version 1 (1.14.4) and Halloween FestiveCraft 1.8.8, all by Hylex Clients (st4rf1re.space), and Chromium Client 26.2 (Launcher, Standard, Shaders). They have their own "Hylex" list on the Versions page (edition "hylex"; see EDITIONS in js/clients.js).
Their `local` in js/clients.js is the full URL. Their sizes and asset parts are listed in REMOTE in scripts/update-sizes.py.

**Game settings** (mouse, video, sound, keybinds) need nothing per client: js/gamesettings.js finds every options file
on this site (localStorage `<namespace>.g` or an `options.txt` in a client's IndexedDB file system) and keeps them in
step with the shared copy on the Settings page. A new client joins in once it has saved its options for the first time.
