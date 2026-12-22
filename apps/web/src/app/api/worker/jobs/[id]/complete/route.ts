import { authenticateWorker, completeCreativeJob, completeSchema } from "@sm/core";
import { handle, json, parseJson } from "@/lib/api";

export const maxDuration = 120;
export const POST = handle(async (req, { params }) => {
  const w = await authenticateWorker(req.headers.get("authorization"));
  return json(await completeCreativeJob(w, (await params).id!, await parseJson(req, completeSchema)));
});
