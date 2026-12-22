import { z } from "zod";
import { saveYoutubeKey } from "@sm/core";
import { apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

/** The free YouTube Data API key. Checked with YouTube, stored encrypted, never returned. "" removes it. */
export const POST = handle(async (req) => {
  const user = await apiUserRecentAuth();
  const { key } = await parseJson(req, z.object({ key: z.string().trim().max(200) }));
  await saveYoutubeKey(user.id, key);
  return json({ ok: true, configured: Boolean(key) });
});
