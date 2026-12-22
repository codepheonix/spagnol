import { z } from "zod";
import { saveStockKey } from "@sm/core";
import { apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

export const POST = handle(async (req) => { const u = await apiUserRecentAuth(), b = await parseJson(req, z.object({ provider: z.enum(["pexels", "pixabay"]), key: z.string().trim().max(200) })); await saveStockKey(u.id, b.provider, b.key); return json({ ok: true }); });
