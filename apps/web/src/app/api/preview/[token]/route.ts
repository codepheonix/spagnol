import { previewAsset } from "@sm/core";
import { handle, HttpError } from "@/lib/api";
import { streamAsset } from "@/lib/stream-asset";

/** Plays one finished file named by a signed link that ends after an hour. No session: the link itself is the permission, for that file only. */
export const GET = handle(async (req, { params }) => {
  const asset = await previewAsset((await params).token!);
  if (!asset) throw new HttpError(404, "This preview link has ended. Ask for a new one.", "preview_ended");
  const r = await streamAsset(req, asset, "private, no-store");
  r.headers.set("x-robots-tag", "noindex, nofollow"); r.headers.set("referrer-policy", "no-referrer");
  return r;
});
