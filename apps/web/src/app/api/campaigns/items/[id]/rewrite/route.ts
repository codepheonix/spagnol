import { z } from "zod";
import { rewriteItem } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** Sends one piece back to the writer: with the owner's own words when given ("Tell AI what you want to change"), otherwise with the reason the earlier version was refused. The earlier version is kept. Nothing is published by this. */
export const POST = handle(async (req, { params }) => {
  const u = await apiUser(), body = z.object({ note: z.string().trim().max(500).optional() }).parse(await req.json().catch(() => ({})));
  return json({ item: await rewriteItem(u.id, (await params).id!, body.note || undefined) }, { status: 202 });
});
