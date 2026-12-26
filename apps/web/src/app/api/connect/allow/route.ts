import { z } from "zod";
import { answerConnect } from "@sm/core";
import { apiUser, apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";
const schema = z.object({ request: z.record(z.string(), z.string().max(2500)), allow: z.boolean(), brandId: z.string().max(60), scopes: z.array(z.string().max(30)).max(12) });
/** The owner's yes or no to an assistant. Saying yes needs a recent password, like making a key by hand. */
export const POST = handle(async (req) => { const b = await parseJson(req, schema), u = b.allow ? await apiUserRecentAuth() : await apiUser(); return json({ redirectUrl: await answerConnect(u.id, b.request, b) }); });
