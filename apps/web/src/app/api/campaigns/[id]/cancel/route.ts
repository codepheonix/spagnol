import { cancelCampaign } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** Stops one generation that is still working. What was already made stays; nothing is deleted and nothing else is stopped. */
export const POST = handle(async (_req, { params }) => { const u = await apiUser(), c = await cancelCampaign(u.id, (await params).id!); return json({ status: (c as { status?: string } | null)?.status ?? "stopped" }); });
