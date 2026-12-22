import { z } from "zod";
import { removeKnowledge, setKnowledgeApproved } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Approving says "this is true and may be used in my content". */
export const PATCH = handle(async (req, { params }) => { const u = await apiUser(); await setKnowledgeApproved(u.id, (await params).id!, (await parseJson(req, z.object({ approved: z.boolean() }))).approved); return json({ ok: true }); });
export const DELETE = handle(async (_r, { params }) => { const u = await apiUser(); await removeKnowledge(u.id, (await params).id!); return json({ ok: true }); });
