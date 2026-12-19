import { estimateVideo, videoOptionsSchema } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** The plan and price for this idea with the chosen model. Spends nothing. */
export const POST = handle(async (req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const plan = await estimateVideo(user.id, id, await parseJson(req, videoOptionsSchema));
  return json({ plan: { ...plan, clips: plan.clips.map(({ index, seconds }) => ({ index, seconds })) } });
});
