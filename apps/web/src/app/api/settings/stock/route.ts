import { z } from "zod";
import { saveStockKey, setStockOn } from "@sm/core";
import { apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

export const POST = handle(async (req) => { const u = await apiUserRecentAuth(), b = await parseJson(req, z.union([z.object({ provider: z.enum(["pexels", "pixabay"]), key: z.string().trim().max(200) }), z.object({ provider: z.literal("commons"), on: z.boolean() })])); if ("on" in b) await setStockOn(u.id, b.provider, b.on); else await saveStockKey(u.id, b.provider, b.key); return json({ ok: true }); });
