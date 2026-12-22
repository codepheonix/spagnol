import { z } from "zod";
import { analyseWebsite } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

export const maxDuration = 300;
/** Reads the workspace's own public website into drafts. Nothing is approved by this. */
export const POST = handle(async (req) => { const u = await apiUser(); return json(await analyseWebsite(u.id, (await parseJson(req, z.object({ brandId: z.string().min(1) }))).brandId)); });
