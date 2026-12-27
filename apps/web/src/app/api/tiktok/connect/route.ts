import { z } from "zod";
import { disconnectTikTok, startTikTok } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

const schema = z.object({ brandId: z.string().min(1) });
/** The address of TikTok's own sign-in page for this workspace. */
export const POST = handle(async (req) => { const u = await apiUser(); return json(await startTikTok(u.id, (await parseJson(req, schema)).brandId)); });
export const DELETE = handle(async (req) => { const u = await apiUser(); await disconnectTikTok(u.id, (await parseJson(req, schema)).brandId); return json({ ok: true }); });
