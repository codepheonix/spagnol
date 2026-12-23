import { rewriteHeld } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** Writes a week's held pieces again: their stored answers are discarded and the model is asked again by today's rules. */
export const POST = handle(async (_req, { params }) => { const u = await apiUser(); return json(await rewriteHeld(u.id, (await params).id!)); });
