import { z } from "zod";
import { addStockClip, searchStock } from "@sm/core";
import { apiBrand, apiUser, handle, json, parseJson } from "@/lib/api";

export const maxDuration = 300;
const src = z.enum(["pexels", "pixabay", "commons"]);
export const GET = handle(async (req) => { const u = await apiUser(), q = new URL(req.url).searchParams; await apiBrand(u, q.get("brandId")); return json({ clips: (await searchStock(src.parse(q.get("source")), z.string().min(2).max(100).parse(q.get("q")))).map(({ fileUrl: _f, ...c }) => c) }); });
/** Copies the clip into the workspace with its licence. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string(), source: src, q: z.string().min(2).max(100), externalId: z.string().max(40) })); const c = await addStockClip(u.id, b.brandId, b.source, b.q, b.externalId); return json({ clip: { id: c.id } }, { status: 201 }); });
