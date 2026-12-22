import { z } from "zod";
import { autopilotOf, runDiscovery } from "@sm/core";
import { apiBrand, apiUser, handle, json, parseJson } from "@/lib/api";

export const maxDuration = 300;
/** Reads the workspace's discovery sources now. Each source reports what it found, or why it failed. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await apiBrand(u, (await parseJson(req, z.object({ brandId: z.string().min(1) }))).brandId), a = autopilotOf(b); return json(await runDiscovery(b.id, a.sources, a.pillars)); });
