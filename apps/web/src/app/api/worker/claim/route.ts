import { authenticateWorker, claimCreativeJob, claimSchema } from "@sm/core";
import { handle, json, parseJson } from "@/lib/api";

/** A local creative worker asks for its next job (its own token, never a browser session). */
export const POST = handle(async (req) => {
  const w = await authenticateWorker(req.headers.get("authorization"));
  return json(await claimCreativeJob(w, await parseJson(req, claimSchema)));
});
