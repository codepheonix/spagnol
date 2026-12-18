import { z } from "zod";
import { connectBrightBeanWithKey } from "@sm/core";
import { apiBrand, apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

const schema = z.object({ apiKey: z.string().min(10).max(200) });

/** The alternative to signing in: a BrightBean workspace API key. Recent sign-in required; checked with BrightBean before it is stored. */
export const POST = handle(async (req, { params }) => {
  const user = await apiUserRecentAuth();
  const brand = await apiBrand(user, (await params).id);
  const { apiKey } = await parseJson(req, schema);
  return json(await connectBrightBeanWithKey(user.id, brand.id, apiKey));
});
