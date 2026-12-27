import { searchSchema, searchTrends } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** One subject, every chosen network, each with its own answer. */
export const POST = handle(async (req) => { const u = await apiUser(); return json(await searchTrends(u.id, await parseJson(req, searchSchema))); });
