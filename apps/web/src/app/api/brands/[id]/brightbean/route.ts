import { brightBeanStatus, disconnectBrightBean } from "@sm/core";
import { apiBrand, apiUser, handle, json } from "@/lib/api";

/** BrightBean connection of this workspace. Never returns a token or key. */
export const GET = handle(async (_req, { params }) => {
  const user = await apiUser();
  const brand = await apiBrand(user, (await params).id);
  return json(await brightBeanStatus(user.id, brand.id));
});

/** Disconnect: revokes the BrightBean sign-in and marks its accounts disconnected (posts and history are kept). */
export const DELETE = handle(async (_req, { params }) => {
  const user = await apiUser();
  const brand = await apiBrand(user, (await params).id);
  await disconnectBrightBean(user.id, brand.id);
  return json({ ok: true });
});
