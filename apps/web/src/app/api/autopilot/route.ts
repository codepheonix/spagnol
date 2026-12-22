import { z } from "zod";
import { hasRecentAuth, saveAutopilot } from "@sm/core";
import { apiSession, handle, json, parseJson } from "@/lib/api";

/** Saves the Autopilot settings. Turning on full autopilot needs a recently entered password. */
export const PUT = handle(async (req) => { const { user, session } = await apiSession(), b = await parseJson(req, z.object({ brandId: z.string().min(1), settings: z.unknown() })); return json({ settings: await saveAutopilot(user.id, b.brandId, b.settings, { recentAuth: hasRecentAuth(session) }) }); });
