import { z } from "zod";
import { saveGeminiKey } from "@sm/core";
import { apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

/** The owner's Gemini key: checked with Google, stored encrypted, never returned. "" removes it. */
export const POST = handle(async (req) => { const u = await apiUserRecentAuth(); return json({ ok: true, ...(await saveGeminiKey(u.id, await parseJson(req, z.object({ key: z.string().trim().max(300).optional(), noBilling: z.boolean().default(false), model: z.string().trim().max(80).optional() })))) }); });
