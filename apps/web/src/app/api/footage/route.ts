import { addClipSchema, addUploadedClip } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

export const maxDuration = 120;
export const POST = handle(async (req) => { const u = await apiUser(); const c = await addUploadedClip(u.id, await parseJson(req, addClipSchema)); return json({ clip: { id: c.id } }, { status: 201 }); });
