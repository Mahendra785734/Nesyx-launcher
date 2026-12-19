"""Hosts a game page that is too big for GitHub, gzipped first (for a game repo that is short on room).

Like split-big-client.py, but the page is gzipped (147 MB -> 110 MB for Aero 1.21.1) and the gzip is cut into
45 MB parts saved next to the new index.html (<name>-0.bin, <name>-1.bin...). index.html downloads the parts,
unpacks them in the browser (DecompressionStream) and opens the original page. Only for single-file pages that
load nothing relative to themselves (the page gets no <base>).

In js/client-sizes.js (scripts/update-sizes.py REMOTE) give the client {"files": {"parts": [...], "gz": True}},
so "Download offline" (js/offline.js) unpacks it too.

    python3 scripts/split-big-client-gz.py path/to/Big-Client.html <folder>/ <name> "<title>"
"""
import gzip, json, os, sys

TEMPLATE = r'''<!DOCTYPE html>
<html lang="en" style="width:100%;height:100%;background:#0d1117">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>__TITLE__</title>
<style>
body{margin:0;height:100%;display:flex;align-items:center;justify-content:center;font:16px system-ui,sans-serif;color:#e8eef6;background:radial-gradient(circle at 50% 30%,#1d3b5c,#0d1117 70%)}
.box{width:min(420px,86vw);text-align:center}
h1{font-size:22px;margin:0 0 6px}
p{margin:0 0 18px;color:#a9b8cc;font-size:14px}
.bar{height:10px;border-radius:99px;background:#ffffff1a;overflow:hidden}
.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#3d9dff,#7be0ff);transition:width .2s}
.err{color:#ff8a9a}
</style>
</head>
<body>
<div class="box"><h1>Starting __TITLE__</h1><p id="st">Downloading game files… 0%</p><div class="bar"><i id="bar"></i></div></div>
<script>
/* Feather Launcher: GitHub can't store files over 100 MB, so this game's page is stored gzipped, in parts
   next to this file. This page downloads them, unpacks them and opens the original page.
   Made by featherlauncher/scripts/split-big-client-gz.py. */
(function () {
  var PARTS = __PARTS__, SIZE = __SIZE__;
  var st = document.getElementById("st"), bar = document.getElementById("bar");
  var got = new Array(PARTS.length).fill(0);
  function show() {
    var n = got.reduce(function (a, b) { return a + b; }, 0), pct = Math.min(100, Math.floor(n / SIZE * 100));
    st.textContent = "Downloading game files… " + pct + "% (" + (n / 1048576).toFixed(0) + " of " + (SIZE / 1048576).toFixed(0) + " MB)";
    bar.style.width = pct + "%";
  }
  function get(i) {
    return fetch(PARTS[i]).then(function (r) {
      if (!r.ok) throw new Error(PARTS[i] + ": " + r.status);
      if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (b) { got[i] = b.byteLength; show(); return [b]; });
      var reader = r.body.getReader(), chunks = [];
      return (function pump() {
        return reader.read().then(function (x) {
          if (x.done) return chunks;
          chunks.push(x.value); got[i] += x.value.byteLength; show(); return pump();
        });
      })();
    });
  }
  if (typeof DecompressionStream === "undefined") {
    st.className = "err"; st.textContent = "This browser is too old for this game. Use a recent Chrome, Edge or Firefox."; return;
  }
  /* two downloads at a time keeps memory and bandwidth reasonable on slower devices */
  var out = new Array(PARTS.length), next = 0;
  function worker() { if (next >= PARTS.length) return Promise.resolve(); var i = next++; return get(i).then(function (c) { out[i] = new Blob(c); return worker(); }); }
  Promise.all([worker(), worker()]).then(function () {
    st.textContent = "Unpacking the game…"; bar.style.width = "100%";
    return new Response(new Blob(out).stream().pipeThrough(new DecompressionStream("gzip"))).blob();
  }).then(function (page) {
    st.textContent = "Opening the game…";
    var url = URL.createObjectURL(new Blob([page], { type: "text/html;charset=utf-8" }));
    location.replace(url + location.hash);
  }).catch(function (e) {
    st.className = "err";
    st.textContent = "Couldn't download the game files (" + e.message + "). Check your connection and reload.";
  });
})();
</script>
</body>
</html>
'''
CHUNK = 45 * 1024 * 1024

def main():
    src, folder, name, title = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
    data = gzip.compress(open(src, "rb").read(), compresslevel=9, mtime=0)
    os.makedirs(folder, exist_ok=True)
    names = []
    for n, i in enumerate(range(0, len(data), CHUNK)):
        fn = f"{name}-{n}.bin"
        open(os.path.join(folder, fn), "wb").write(data[i:i + CHUNK])
        names.append(fn)
    esc = title.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    html = TEMPLATE.replace("__PARTS__", json.dumps(names)).replace("__SIZE__", str(len(data))).replace("__TITLE__", esc)
    open(os.path.join(folder, "index.html"), "w", encoding="utf-8").write(html)
    print(f"{folder}: {len(names)} parts, {len(data) / 1048576:.0f} MB gzipped, index.html {len(html.encode())} bytes")

if __name__ == "__main__":
    main()
