/* Cloudflare Workers entry (see wrangler.jsonc). Cloudflare serves files in dist/ by itself and only runs this for
   requests that don't match one: the big game files the build left out, /api/tes, sign-in and Bedrock's server. */
import { handle } from "./handler.js";

export default { fetch: request => handle(request) };
