/* Cloudflare Pages build: copies the launcher into dist/ for Cloudflare to serve.
   Cloudflare Pages won't take any single file over 25 MiB, and many game files are bigger. Those are left out of
   dist/ and listed in dist/_routes.json instead, so requests for them go to functions/[[path]].js, which streams them
   from this same repo's GitHub Pages copy (eaglercraftlaunchers.github.io/featherlauncher/). Nothing needs splitting:
   a new big client added to clients/ is picked up automatically on the next build.

   Cloudflare settings: build command "node scripts/cf-build.mjs", build output directory "dist". */
import { readdirSync, statSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const OUT = "dist";
const LIMIT = 25 * 1024 * 1024;
/* not part of the website: repo tooling, Vercel-only files, and the server code (Cloudflare reads functions/ and worker/ itself) */
const SKIP = new Set([".git", ".github", "node_modules", OUT, "functions", "worker", "wrangler.jsonc", "api", "scripts", "vercel.json", ".vercel", "firestore.rules"]);
/* paths the function always handles (sign-in, the servers list, Bedrock's network server) */
const ALWAYS = ["/api/*", "/__/*", "/clients/bedrock/__cronus/*", "/clients/bedrock/cronus-music.zip"];

rmSync(OUT, { recursive: true, force: true });
const big = [];
let files = 0;
(function walk(rel) {
  for (const name of readdirSync(rel || ".")) {
    if (!rel && SKIP.has(name)) continue;
    const src = rel ? join(rel, name) : name, st = statSync(src);
    if (st.isDirectory()) { walk(src); continue; }
    if (st.size > LIMIT) { big.push("/" + src.split("\\").join("/")); continue; }
    mkdirSync(join(OUT, rel || "."), { recursive: true });
    copyFileSync(src, join(OUT, src));
    files++;
  }
})("");

const include = [...ALWAYS];
for (const p of big.sort()) {
  include.push(p);
  /* a folder's index.html is also asked for as the folder itself (clients/26.3/) */
  if (p.endsWith("/index.html")) include.push(p.slice(0, -"index.html".length));
}
if (include.length > 100) throw new Error(`_routes.json allows 100 rules, this needs ${include.length}`);
writeFileSync(join(OUT, "_routes.json"), JSON.stringify({ version: 1, include, exclude: [] }, null, 2));

console.log(`Copied ${files} files to ${OUT}/.`);
console.log(`${big.length} files are over 25 MiB and will be streamed from GitHub Pages:`);
for (const p of big) console.log("  " + p);
