import { z } from "zod";
import { authenticateWorker, reportProgress } from "@sm/core";
import { handle, json, parseJson } from "@/lib/api";

export const POST = handle(async (req, { params }) => {
  const w = await authenticateWorker(req.headers.get("authorization"));
  return json(await reportProgress(w, (await params).id!, await parseJson(req, z.object({ progress: z.number(), stage: z.string().max(200) }))));
});
