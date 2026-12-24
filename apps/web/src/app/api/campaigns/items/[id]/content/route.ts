import { z } from "zod";
import { editItemContent } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** The owner's own edit of a piece's words. Saved as a new version; it passes the same checks as a written one. */
export const PUT = handle(async (req, { params }) => { const u = await apiUser(), b = await parseJson(req, z.object({ content: z.unknown() })); return json(await editItemContent(u.id, (await params).id!, b.content), { status: 202 }); });
