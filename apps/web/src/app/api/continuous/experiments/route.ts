import { z } from "zod";
import { addExperiments } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Stores measured (or published and attributed) model experiments, each with the conditions it was run under. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string().min(1), experiments: z.array(z.unknown()).min(1).max(40) })); return json(await addExperiments(u.id, b.brandId, b.experiments)); });
