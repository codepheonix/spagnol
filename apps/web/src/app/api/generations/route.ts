import { estimateGeneration, estimateSchema, generatorModels } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** The models a switched-on service offers in vertical format with a known price. */
export const GET = handle(async (req) => { await apiUser(); return json({ models: await generatorModels(new URL(req.url).searchParams.get("provider") ?? "") }); });
/** Asks for a price. Nothing is bought here. */
export const POST = handle(async (req) => { const u = await apiUser(); const g = await estimateGeneration(u.id, await parseJson(req, estimateSchema)); return json({ generation: { id: g.id, estimateUsd: g.estimateUsd, priceSource: g.priceSource } }, { status: 201 }); });
