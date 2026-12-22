import { z } from "zod";
import { createWorker, listWorkers } from "@sm/core";
import { apiUser, apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

export const GET = handle(async () => json({ workers: await listWorkers((await apiUser()).id) }));
/** Creates a computer's token. It is returned once; only its hash is stored. */
export const POST = handle(async (req) => {
  const user = await apiUserRecentAuth();
  const { name } = await parseJson(req, z.object({ name: z.string().max(60).default("") }));
  return json(await createWorker(user.id, name), { status: 201, headers: { "cache-control": "no-store" } });
});
