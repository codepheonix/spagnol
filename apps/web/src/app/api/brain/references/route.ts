import { z } from "zod";
import { KINDS, autopilotOf, runDiscovery } from "@sm/core";
import { apiBrand, apiUser, handle, json, parseJson } from "@/lib/api";

/** A link the owner pastes as a reference. Only what the platform publishes about any link is read: title and creator. */
export const POST = handle(async (req) => {
  const u = await apiUser(), i = await parseJson(req, z.object({ brandId: z.string().min(1), url: z.string().trim().url().max(500).startsWith("https://"), kind: z.enum(KINDS).default("evergreen") })), b = await apiBrand(u, i.brandId);
  return json(await runDiscovery(b.id, [{ name: "Added by hand", route: `url:${i.url}`, kind: i.kind }], autopilotOf(b).pillars));
});
