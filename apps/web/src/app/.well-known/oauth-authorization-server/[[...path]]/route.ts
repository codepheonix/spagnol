import { authorizationServer } from "@sm/core";
import { json } from "@/lib/api";
export const dynamic = "force-dynamic";
/** Tells an assistant how the owner's yes is asked for and exchanged. Public by design; holds no secret. */
export const GET = () => json(authorizationServer(), { headers: { "cache-control": "public, max-age=300", "access-control-allow-origin": "*" } });
