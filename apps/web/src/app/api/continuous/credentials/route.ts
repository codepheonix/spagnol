import { z } from "zod";
import { saveProviderCredentials } from "@sm/core";
import { apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

/** Stores a discovery provider's credentials after the provider accepted them. Needs a recently entered password; nothing is returned. */
export const POST = handle(async (req) => { const u = await apiUserRecentAuth(), b = await parseJson(req, z.object({ provider: z.enum(["youtube", "reddit", "github", "instagram"]), apiKey: z.string().max(600).optional(), clientId: z.string().max(200).optional(), clientSecret: z.string().max(200).optional() })); return json(await saveProviderCredentials(u.id, b.provider, b)); });
