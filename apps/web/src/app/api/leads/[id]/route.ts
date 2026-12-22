import { leadUpdateSchema, updateLead } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

export const PATCH = handle(async (req, { params }) => { const u = await apiUser(); const l = await updateLead(u.id, (await params).id!, await parseJson(req, leadUpdateSchema)); return json({ lead: { id: l.id, stage: l.stage } }); });
