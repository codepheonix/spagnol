import { z } from "zod";
import { approveGeneration } from "@sm/core";
import { apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

/** Approves one price and starts the clip. The only route that can spend money on AI video. */
export const POST = handle(async (req, { params }) => { const u = await apiUserRecentAuth(); const g = await approveGeneration(u.id, (await params).id!, (await parseJson(req, z.object({ confirmedUsd: z.number() }))).confirmedUsd); return json({ generation: { id: g.id, status: g.status } }); });
