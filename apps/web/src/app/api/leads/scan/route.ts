import { z } from "zod";
import { scanInbox } from "@sm/core";
import { apiBrand, apiUser, handle, json, parseJson } from "@/lib/api";

export const POST = handle(async (req) => { const u = await apiUser(), b = await apiBrand(u, (await parseJson(req, z.object({ brandId: z.string().min(1) }))).brandId); return json(await scanInbox(b.id)); });
