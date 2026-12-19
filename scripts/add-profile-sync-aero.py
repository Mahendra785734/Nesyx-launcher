"""Gives Aero 1.21.1 (IdeunClient, NeoForge 1.21.1 + Create Aeronautics, compiled to WASM) the launcher's username and skin.

Aero isn't a normal Eaglercraft client: it never reads "_eaglercraftX.p". It keeps its game folder in IndexedDB
("eagler-1.21.1-data", store "fs"), and the offline player name is the file "/mc/username.txt". It has no custom
skin setting at all: an offline player gets one of Minecraft's 18 default skins, picked from the player's UUID
(DefaultPlayerSkin: floorMod(uuid.hashCode(), 18), offline UUID = v3 MD5 of "OfflinePlayer:" + name).

This adds a small script (marked /*feather-profile-aero*/) right before the page's start-up script. It:
  - wraps EP.persistLoad: when the launcher name (localStorage "eag.name") changed since it was last handed over
    (featherapp.nameAero), it replaces /mc/username.txt before the game reads it, and saves that to IndexedDB too.
    A name changed inside the game stays until the launcher name changes again.
  - wraps EP.res: the one default skin the player's own UUID picks is answered with the launcher skin
    (localStorage "eag.skin", written by js/skins.js), redrawn for that skin's arm width if needed. Everyone else
    keeps the normal default skins. A signed-in Microsoft account still shows its real skin.

    python3 scripts/add-profile-sync-aero.py path/to/aero1.21.1.html [...]
"""
import sys

MARK = b"/*feather-profile-aero*/"
SNIPPET = b"""<script>
""" + MARK + br""" (function () {
  // Feather Launcher: the launcher's username and skin in Aero (see featherlauncher/scripts/add-profile-sync-aero.py)
  if (!window.EP) return;
  var NAME_FILE = '/mc/username.txt', KEY = 'featherapp.nameAero';
  var ls = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var launcher = (ls('eag.name') || '').trim().replace(/[^A-Za-z0-9_]/g, '_').slice(0, 16);
  var player = '';
  // ---- username: before the game reads its saved folder
  var load = EP.persistLoad;
  EP.persistLoad = function (cb) {
    load.call(EP, function (n) {
      try {
        var a = EP.__restored || [], i = a.indexOf(NAME_FILE);
        if (launcher && ls(KEY) !== launcher) {
          var b = new Int8Array(new TextEncoder().encode(launcher));
          if (i >= 0) a[i + 1] = b; else { a.push(NAME_FILE, b); n++; }
          EP.idb.apply([['put', NAME_FILE, b]]).then(function () { try { localStorage.setItem(KEY, launcher); } catch (e) { } });
          player = launcher;
        } else if (i >= 0) player = new TextDecoder().decode(a[i + 1]).trim();
      } catch (e) { console.warn('[feather] username', e); }
      cb(n);
    });
  };
  // ---- skin
  var rec = null; try { rec = JSON.parse(ls('eag.skin') || 'null'); } catch (e) { }
  if (!rec || !rec.png) return;
  var SKINS = ['alex', 'ari', 'efe', 'kai', 'makena', 'noor', 'steve', 'sunny', 'zuri'];
  function md5(bytes) {
    var K = [], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], i;
    for (i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
    var n = bytes.length, words = new Int32Array(((n + 8 >> 6) + 1) << 4);
    for (i = 0; i < n; i++) words[i >> 2] |= bytes[i] << (i % 4 << 3);
    words[n >> 2] |= 0x80 << (n % 4 << 3); words[words.length - 2] = n * 8;
    var h = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476];
    for (var o = 0; o < words.length; o += 16) {
      var a = h[0], b = h[1], c = h[2], d = h[3];
      for (i = 0; i < 64; i++) {
        var f, g, r = i >> 4;
        if (r === 0) { f = (b & c) | (~b & d); g = i; } else if (r === 1) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
        else if (r === 2) { f = b ^ c ^ d; g = (3 * i + 5) % 16; } else { f = c ^ (b | ~d); g = (7 * i) % 16; }
        var t = d; d = c; c = b;
        var x = (a + f + K[i] + words[o + g]) | 0, s = S[(r << 2) | (i & 3)];
        b = (b + ((x << s) | (x >>> (32 - s)))) | 0; a = t;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
    }
    var out = new Uint8Array(16); for (i = 0; i < 16; i++) out[i] = (h[i >> 2] >>> (i % 4 << 3)) & 255;
    return out;
  }
  // the default skin Minecraft picks for an offline player of this name: [path, slim]
  function pick(name) {
    var u = md5(new TextEncoder().encode('OfflinePlayer:' + name));
    u[6] = (u[6] & 0x0f) | 0x30; u[8] = (u[8] & 0x3f) | 0x80;
    var dv = new DataView(u.buffer), hash = dv.getInt32(0) ^ dv.getInt32(4) ^ dv.getInt32(8) ^ dv.getInt32(12);
    var i = ((hash % 18) + 18) % 18, slim = i < 9;
    return ['assets/minecraft/textures/entity/player/' + (slim ? 'slim/' : 'wide/') + SKINS[i % 9] + '.png', slim];
  }
  // the launcher skin as PNG bytes, once for each arm width
  var png = {};
  var img = new Image();
  img.onload = function () {
    [false, true].forEach(function (slim) {
      var c = document.createElement('canvas'); c.width = c.height = 64;
      var g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0);
      if (slim !== !!rec.slim) {
        // redraw both arms and their overlays for the other arm width (3 <-> 4 pixels), face by face
        var from = rec.slim ? 3 : 4, to = slim ? 3 : 4;
        [[40, 16], [40, 32], [32, 48], [48, 48]].forEach(function (p) {
          var x = p[0], y = p[1];
          g.clearRect(x, y, 16, 16);
          var face = function (sx, sy, sw, sh, dx, dy, dw) { g.drawImage(img, x + sx, y + sy, sw, sh, x + dx, y + dy, dw, sh); };
          face(4, 0, from, 4, 4, 0, to);                        // top
          face(4 + from, 0, from, 4, 4 + to, 0, to);            // bottom
          face(0, 4, 4, 12, 0, 4, 4);                           // outer side
          face(4, 4, from, 12, 4, 4, to);                       // front
          face(4 + from, 4, 4, 12, 4 + to, 4, 4);               // inner side
          face(8 + from, 4, from, 12, 8 + to, 4, to);           // back
        });
      }
      c.toBlob(function (b) { if (b) b.arrayBuffer().then(function (ab) { png[slim] = new Int8Array(ab); }); }, 'image/png');
    });
  };
  img.src = rec.png;
  var target = null, targetFor = null;
  var res = EP.res;
  EP.res = function (name) {
    if (player && name.indexOf('textures/entity/player/') >= 0) {
      if (targetFor !== player) { target = pick(player); targetFor = player; console.log('[feather] skin for ' + player + ': ' + target[0]); }
      if (name.replace(/^\/+/, '') === target[0] && png[target[1]]) return png[target[1]];
    }
    return res.apply(this, arguments);
  };
})();
</script>
"""

# the page's start-up script is the last <script> without an id (after the "guard" script)
ANCHOR = b'<script id="guard">'

for path in sys.argv[1:]:
    with open(path, "rb") as f:
        data = f.read()
    if MARK in data:
        print("already has the profile sync:", path)
        continue
    i = data.find(ANCHOR)
    if i < 0:
        sys.exit("can't find the guard script in " + path)
    j = data.find(b"</script>", i)
    j += len(b"</script>")
    data = data[:j] + b"\n" + SNIPPET + data[j:]
    with open(path, "wb") as f:
        f.write(data)
    print("added the profile sync:", path)
