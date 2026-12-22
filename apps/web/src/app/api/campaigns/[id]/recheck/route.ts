import { recheckCampaign } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** Checks a week's finished pieces again with today's rules and approved knowledge. No model is called; a piece can only be held back, never released. */
export const POST = handle(async (_req, { params }) => { const u = await apiUser(); return json(await recheckCampaign(u.id, (await params).id!)); });
