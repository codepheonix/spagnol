import { startBrightBeanConnect } from "@sm/core";
import { apiBrand, apiUser, handle, json } from "@/lib/api";

/** Starts "Connect with BrightBean" for THIS workspace (OAuth + PKCE; the state binds workspace and user). */
export const POST = handle(async (_req, { params }) => {
  const user = await apiUser();
  const brand = await apiBrand(user, (await params).id);
  return json(await startBrightBeanConnect(user.id, brand.id));
});
