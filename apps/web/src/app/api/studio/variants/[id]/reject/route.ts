import { z } from "zod";
import { rejectReasonSchema, rejectVariant } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** A reason is optional. When one is given it goes to the AI Brain's memory. */
export const POST = handle(async (req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const why = z.object({ reason: rejectReasonSchema.optional(), note: z.string().trim().max(400).optional() }).parse(await req.json().catch(() => ({})));
  const v = await rejectVariant(user.id, id, why);
  return json({ variant: { id: v.id, status: v.status } });
});
