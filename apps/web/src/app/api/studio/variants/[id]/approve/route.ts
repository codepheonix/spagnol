import { approveSchema, approveVariant } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Approves a video and schedules one post per chosen account (published later by the queue). */
export const POST = handle(async (req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const v = await approveVariant(user.id, id, await parseJson(req, approveSchema));
  return json({ variant: { id: v.id, status: v.status, postIds: v.postIds, scheduledFor: v.scheduledFor } });
});
