import { startResearch } from "@sm/core";
import { apiBrand, apiUser, handle, json } from "@/lib/api";

/** Starts a research run now for the active workspace. A run already in progress is returned instead of a second one. */
export const POST = handle(async (req) => {
  const user = await apiUser();
  const body = (await req.json().catch(() => ({}))) as { brandId?: string };
  const brand = await apiBrand(user, body.brandId ?? null);
  const run = await startResearch(user.id, brand.id, "manual");
  return json({ runId: run.id, status: run.status });
});
