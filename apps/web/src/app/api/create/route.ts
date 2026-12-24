import { generateFromReference, generateSchema } from "@sm/core";
import { apiBrand, apiUser, handle, json, parseJson } from "@/lib/api";

/** GENERATE: starts making the outputs the owner chose from the reference the owner chose. Nothing is published by this. */
export const POST = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, generateSchema); await apiBrand(u, b.brandId); return json(await generateFromReference(u.id, b), { status: 202 }); });
