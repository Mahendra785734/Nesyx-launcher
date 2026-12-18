/* Cloudflare Pages Function: the code lives in worker/handler.js (shared with the Workers setup in wrangler.jsonc). */
import { handle } from "../worker/handler.js";

export const onRequest = ({ request }) => handle(request);
