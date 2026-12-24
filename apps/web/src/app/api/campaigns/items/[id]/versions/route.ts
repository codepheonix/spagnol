import { z } from "zod";
import { itemVersions, restoreItemVersion } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Every version of a piece that is on file, with its words. */
export const GET = handle(async (_req, { params }) => { const u = await apiUser(); return json(await itemVersions(u.id, (await params).id!)); });
/** Brings an earlier version back. The version in use is kept first, so a restore can be undone. */
export const POST = handle(async (req, { params }) => { const u = await apiUser(), b = await parseJson(req, z.object({ version: z.number().int().min(1).max(500) })); return json(await restoreItemVersion(u.id, (await params).id!, b.version), { status: 202 }); });
