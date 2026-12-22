import { z } from "zod";
import { addMemory, memorySchema } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string().min(1), memory: memorySchema })); const m = await addMemory(u.id, b.brandId, b.memory); return json({ memory: { id: m.id } }, { status: 201 }); });
