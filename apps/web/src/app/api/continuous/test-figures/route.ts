import { z } from "zod";
import { addTestPerformance } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Test installations only: figures entered by hand to try the learning. Every row is marked as test data. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string().min(1), rows: z.array(z.object({ briefId: z.string().min(1), platform: z.string().min(1).max(20), language: z.string().min(2).max(5), checkpoint: z.enum(["24h", "72h", "7d", "30d"]), views: z.number().min(0).max(1e9) })).min(1).max(60) })); return json({ testRows: await addTestPerformance(u.id, b.brandId, b.rows) }); });
