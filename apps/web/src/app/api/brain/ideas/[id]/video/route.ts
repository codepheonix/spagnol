import { z } from "zod";
import { latestRenders, startVideo, videoOptionsSchema } from "@sm/core";
import { apiUser, apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";
import { publicRender } from "@/lib/video";

/** The videos made for this idea, newest first. */
export const GET = handle(async (_req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  return json({ renders: (await latestRenders(user.id, [id])).map(publicRender) });
});

/**
 * Starts a paid video. The owner must have confirmed the price shown (the server recomputes it and
 * refuses a different one), and must have entered the password in the last ten minutes.
 */
export const POST = handle(async (req, { params }) => {
  const user = await apiUserRecentAuth();
  const { id } = await params;
  const input = await parseJson(req, videoOptionsSchema.extend({ confirmedUsd: z.number().min(0).max(1000) }));
  const render = await startVideo(user.id, id, input);
  return json({ render: publicRender(render) }, { status: 202 });
});
