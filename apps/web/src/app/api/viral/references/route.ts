import { addReference, addReferenceSchema, listReferences } from "@sm/core";
import { apiBrand, apiUser, handle, json, parseJson } from "@/lib/api";

export const GET = handle(async (req) => {
  const user = await apiUser();
  const b = await apiBrand(user, new URL(req.url).searchParams.get("brandId"));
  return json({ references: await listReferences(user.id, b.id) });
});
/** Saves a link, or a file the owner declares as theirs or licensed. */
export const POST = handle(async (req) => {
  const user = await apiUser();
  const r = await addReference(user.id, await parseJson(req, addReferenceSchema));
  return json({ reference: { id: r.id, status: r.status } }, { status: 201 });
});
