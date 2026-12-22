import { authenticateWorker, workerInput } from "@sm/core";
import { handle } from "@/lib/api";

export const maxDuration = 120;
/** The owner's own (or licensed) file, for the worker that holds the job. */
export const GET = handle(async (req, { params }) => {
  const w = await authenticateWorker(req.headers.get("authorization"));
  const f = await workerInput(w, (await params).id!);
  return new Response(new Uint8Array(f.bytes), { headers: { "content-type": f.mimeType, "cache-control": "private, no-store" } });
});
