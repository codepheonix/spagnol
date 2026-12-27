import { prisma } from "@sm/db";
import { watchReference, watchedOf } from "@sm/core";
import { apiUser, handle, HttpError, json } from "@/lib/api";

/** ANALYSE VIDEO: Gemini watches the public YouTube video. */
export const POST = handle(async (_req, { params }) => { const u = await apiUser(); return json(await watchReference(u.id, (await params).id!), { status: 202 }); });
export const GET = handle(async (_req, { params }) => {
  const u = await apiUser(), r = await prisma.videoReference.findFirst({ where: { id: (await params).id!, brand: { ownerId: u.id } } });
  if (!r) throw new HttpError(404, "Reference not found.", "not_found");
  return json({ status: r.status, error: r.error, watched: Boolean(watchedOf(r)) });
});
