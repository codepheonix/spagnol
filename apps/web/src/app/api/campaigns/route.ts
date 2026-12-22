import { startCampaign, startSchema } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** One instruction starts a week: research, plan, writing, checks, production. Nothing is published by this. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, startSchema); const c = await startCampaign(u.id, b.brandId, b.instruction, "manual", { fromInstruction: b.fromInstruction }); return json({ campaign: { id: c.id } }, { status: 201 }); });
