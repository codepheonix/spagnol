import { syncBrightBeanAccounts } from "@sm/core";
import { apiBrand, apiUser, handle, json } from "@/lib/api";

/** Re-reads the channels this workspace's BrightBean connection may use. */
export const POST = handle(async (_req, { params }) => {
  const user = await apiUser();
  const brand = await apiBrand(user, (await params).id);
  const r = await syncBrightBeanAccounts(user.id, brand.id);
  return json({ imported: r.imported.length, skipped: r.skipped, removed: r.removed, duplicates: r.duplicates });
});
