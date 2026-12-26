import { z } from "zod";
import { audit, setPublishingHold } from "@sm/core";
import { apiUser, apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

/** Holding is always allowed; letting posts out again needs a recent password. */
export const POST = handle(async (req) => {
  const { on } = await parseJson(req, z.object({ on: z.boolean() })), user = on ? await apiUser() : await apiUserRecentAuth();
  await setPublishingHold(on);
  await audit({ actorUserId: user.id, action: on ? "publishing.held" : "publishing.allowed" });
  return json({ ok: true, hold: on });
});
