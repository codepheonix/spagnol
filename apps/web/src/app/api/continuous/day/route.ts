import { z } from "zod";
import { runDayNow } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Queues the editorial director's day now, through the same job queue the schedule uses. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string().min(1) })); return json(await runDayNow(u.id, b.brandId)); });
