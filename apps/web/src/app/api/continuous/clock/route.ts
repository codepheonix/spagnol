import { z } from "zod";
import { advanceTestClock, clearTestClock } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Test installations only: moves the test clock forward. Refused in production. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string().min(1), hours: z.number().int().min(1).max(336) })); return json(await advanceTestClock(u.id, b.brandId, b.hours)); });
export const DELETE = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string().min(1) })); return json(await clearTestClock(u.id, b.brandId)); });
