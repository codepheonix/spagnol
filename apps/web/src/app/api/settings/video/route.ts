import { z } from "zod";
import { getVideoKey, saveVideoKey } from "@sm/core";
import { apiUser, apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

/** The OpenRouter key used only for video. Write-only: GET says whether one is saved. */
export const GET = handle(async () => {
  await apiUser();
  return json({ configured: Boolean(await getVideoKey()) });
});

export const POST = handle(async (req) => {
  const user = await apiUserRecentAuth();
  const { key } = await parseJson(req, z.object({ key: z.string().trim().max(300) }));
  const r = await saveVideoKey(user.id, key);
  return json({ ok: true, configured: Boolean(key), ...r });
});
