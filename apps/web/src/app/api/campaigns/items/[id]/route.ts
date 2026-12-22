import { decideItem, decideSchema } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** The owner approves a piece (with or without a time and an account) or rejects it with a reason the AI Brain remembers. */
export const POST = handle(async (req, { params }) => { const u = await apiUser(); const i = await decideItem(u.id, (await params).id!, await parseJson(req, decideSchema)); return json({ item: { id: i.id, status: i.status } }); });
