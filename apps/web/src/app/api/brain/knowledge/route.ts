import { z } from "zod";
import { knowledgeSchema, saveKnowledge } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string().min(1), item: knowledgeSchema })); const k = await saveKnowledge(u.id, b.brandId, b.item); return json({ item: { id: k.id } }, { status: 201 }); });
