import { measureVariant } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** Asks a worker to look at a finished video as a phone viewer would (word sizes, stillness, empty space, silence). The video's state does not change. */
export const POST = handle(async (_req, { params }) => { const u = await apiUser(), j = await measureVariant(u.id, (await params).id!); return json({ job: j.id, status: j.status }, { status: 202 }); });
