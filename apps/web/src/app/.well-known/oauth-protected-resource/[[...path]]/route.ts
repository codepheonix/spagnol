import { protectedResource } from "@sm/core";
import { json } from "@/lib/api";
export const dynamic = "force-dynamic";
/** Tells an assistant which server gives access to /api/mcp. Public by design; holds no secret. */
export const GET = () => json(protectedResource(), { headers: { "cache-control": "public, max-age=300", "access-control-allow-origin": "*" } });
