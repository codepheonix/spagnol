import { z } from "zod";
import { authenticateWorker, failCreativeJob } from "@sm/core";
import { handle, json, parseJson } from "@/lib/api";

export const POST = handle(async (req, { params }) => {
  const w = await authenticateWorker(req.headers.get("authorization"));
  const b = await parseJson(req, z.object({ message: z.string().max(2000), permanent: z.boolean().default(false) }));
  return json(await failCreativeJob(w, (await params).id!, b.message, b.permanent));
});
