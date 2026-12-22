import { z } from "zod";
import { updateWorker } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

export const POST = handle(async (req, { params }) => {
  const user = await apiUser();
  const { action } = await parseJson(req, z.object({ action: z.enum(["pause", "resume", "revoke"]) }));
  await updateWorker(user.id, (await params).id!, action);
  return json({ ok: true });
});
