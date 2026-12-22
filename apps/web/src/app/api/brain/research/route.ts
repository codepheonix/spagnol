import { z } from "zod";
import { autopilotOf, runResearch } from "@sm/core";
import { apiBrand, apiUser, handle, json, parseJson } from "@/lib/api";

export const maxDuration = 300;
/** Reads the workspace's feeds now. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await apiBrand(u, (await parseJson(req, z.object({ brandId: z.string().min(1) }))).brandId), a = autopilotOf(b); return json(await runResearch(b.id, a.feeds, a.pillars)); });
