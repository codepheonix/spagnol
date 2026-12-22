import { MODEL_ROLES, autopilotOf, estimateRoles, spentThisMonth } from "@sm/core";
import { apiBrand, apiUser, handle, json } from "@/lib/api";

/** For each job: the models that would be tried in order, what a typical answer would cost, and whether the owner's rules allow it. No key is returned. */
export const GET = handle(async (req) => {
  const u = await apiUser(), b = await apiBrand(u, new URL(req.url).searchParams.get("brandId") ?? ""), a = autopilotOf(b);
  return json({ limitUsd: a.maxSpendUsd, spentUsd: await spentThisMonth(b.id), paidFallback: a.paidFallback, roles: await estimateRoles(a, Object.keys(MODEL_ROLES)) });
});
