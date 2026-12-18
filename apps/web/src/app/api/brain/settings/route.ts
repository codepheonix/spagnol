import { saveBrainSettings } from "@sm/core";
import { apiBrand, apiUser, handle, json } from "@/lib/api";

/** Saves the content brain's settings for the active workspace. */
export const POST = handle(async (req) => {
  const user = await apiUser();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const brand = await apiBrand(user, typeof body.brandId === "string" ? body.brandId : null);
  const { brandId: _b, ...settings } = body;
  return json({ settings: await saveBrainSettings(user.id, brand.id, settings) });
});
