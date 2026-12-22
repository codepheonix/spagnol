import { generatorSettingsSchema, generatorStatus, saveGeneratorSettings } from "@sm/core";
import { apiUser, apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

export const GET = handle(async () => { await apiUser(); return json(await generatorStatus()); });
/** Keys, switches and the monthly limit: the password must have been entered recently. */
export const POST = handle(async (req) => { const u = await apiUserRecentAuth(); await saveGeneratorSettings(u.id, await parseJson(req, generatorSettingsSchema)); return json(await generatorStatus()); });
