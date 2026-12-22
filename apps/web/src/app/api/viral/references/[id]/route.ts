import { z } from "zod";
import { analyseReference, deleteReference, setInspiration } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

export const POST = handle(async (req, { params }) => {
  const user = await apiUser();
  const id = (await params).id!;
  const { action } = await parseJson(req, z.object({ action: z.enum(["analyse", "save", "unsave"]) }));
  if (action === "analyse") await analyseReference(user.id, id);
  else await setInspiration(user.id, id, action === "save");
  return json({ ok: true });
});
export const DELETE = handle(async (_req, { params }) => {
  const user = await apiUser();
  await deleteReference(user.id, (await params).id!);
  return json({ ok: true });
});
