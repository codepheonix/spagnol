import { rewriteItem } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** Sends one piece back to the writer, with the reason the earlier version was refused. Nothing is published by this. */
export const POST = handle(async (_req, { params }) => { const u = await apiUser(); return json({ item: await rewriteItem(u.id, (await params).id!) }, { status: 202 }); });
