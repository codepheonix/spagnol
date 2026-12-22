import { z } from "zod";
import { stopAutopilot } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Emergency stop. No confirmation step: stopping must always be one action. */
export const POST = handle(async (req) => { const u = await apiUser(); return json(await stopAutopilot(u.id, (await parseJson(req, z.object({ brandId: z.string().min(1) }))).brandId)); });
