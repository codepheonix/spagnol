import { rehearsePublish, rehearseSchema } from "@sm/core";
import { apiBrand, apiUser, handle, json, parseJson } from "@/lib/api";

/** Says what would be sent, where and when. Creates nothing and sends nothing. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, rehearseSchema); await apiBrand(u, b.brandId); return json(await rehearsePublish(u.id, b)); });
