import { authenticateWorker, workerFootage } from "@sm/core";
import { handle } from "@/lib/api";

export const maxDuration = 120;
/** A clip of the video this worker is filming. */
export const GET = handle(async (req, { params }) => {
  const w = await authenticateWorker(req.headers.get("authorization")), p = await params;
  const f = await workerFootage(w, p.id!, p.mediaId!);
  return new Response(new Uint8Array(f.bytes), { headers: { "content-type": f.mimeType, "cache-control": "private, no-store" } });
});
