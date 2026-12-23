import { z } from "zod";
import { rehearsePublishing } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Says what would happen to every piece in the calendar. Sends nothing. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string().min(1) })); return json(await rehearsePublishing(u.id, b.brandId)); });
