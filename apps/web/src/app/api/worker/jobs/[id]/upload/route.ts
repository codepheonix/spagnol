import { authenticateWorker, putWorkerUpload, startWorkerUpload, uploadSchema } from "@sm/core";
import { handle, HttpError, json, parseJson } from "@/lib/api";

export const maxDuration = 120;
/** Reserves the file and returns a signed address (null when this storage cannot sign). */
export const POST = handle(async (req, { params }) => {
  const w = await authenticateWorker(req.headers.get("authorization"));
  return json(await startWorkerUpload(w, (await params).id!, await parseJson(req, uploadSchema)));
});
/** Fallback for storage without signed addresses: the bytes come here. */
export const PUT = handle(async (req, { params }) => {
  const w = await authenticateWorker(req.headers.get("authorization"));
  const mediaId = new URL(req.url).searchParams.get("mediaId");
  if (!mediaId) throw new HttpError(400, "mediaId is required.", "bad_request");
  await putWorkerUpload(w, (await params).id!, mediaId, Buffer.from(await req.arrayBuffer()));
  return json({ ok: true });
});
