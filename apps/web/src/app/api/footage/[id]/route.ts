import { z } from "zod";
import { removeClip, updateClip } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

export const PATCH = handle(async (req, { params }) => { const u = await apiUser(); await updateClip(u.id, (await params).id!, (await parseJson(req, z.object({ shows: z.string().min(5).max(300) }))).shows); return json({ ok: true }); });
export const DELETE = handle(async (_r, { params }) => { const u = await apiUser(); await removeClip(u.id, (await params).id!); return json({ ok: true }); });
