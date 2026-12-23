import { z } from "zod";
import { startMission } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** The owner's one sentence. Continuous operation starts from it; no subject is supplied. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string().min(1), mission: z.string().trim().min(20).max(600) })); return json(await startMission(u.id, b.brandId, b.mission)); });
