import { rejectVariant } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

export const POST = handle(async (_req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const v = await rejectVariant(user.id, id);
  return json({ variant: { id: v.id, status: v.status } });
});
