import { rerenderVariant } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** Renders the variant again with the next colour theme (free). */
export const POST = handle(async (_req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const v = await rerenderVariant(user.id, id);
  return json({ variant: { id: v.id, status: v.status } });
});
