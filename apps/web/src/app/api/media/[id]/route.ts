import { z } from "zod";
import { prisma } from "@sm/db";
import { deleteMedia } from "@sm/core";
import { apiUser, handle, json, parseJson, HttpError } from "@/lib/api";
import { streamAsset } from "@/lib/stream-asset";

/**
 * Streams the private object to the signed-in owner (preview). Answers byte ranges, which Safari and
 * iOS need to play video; `?download=1` saves the file instead of showing it.
 */
export const GET = handle(async (req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const asset = await prisma.mediaAsset.findFirst({ where: { id, brand: { ownerId: user.id } } });
  if (!asset) throw new HttpError(404, "Not found.", "not_found");
  return streamAsset(req, asset, "private, max-age=3600");
});

export const PATCH = handle(async (req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const asset = await prisma.mediaAsset.findFirst({ where: { id, brand: { ownerId: user.id } } });
  if (!asset) throw new HttpError(404, "Not found.", "not_found");
  const input = await parseJson(req, z.object({ altText: z.string().max(1000).optional().nullable(), caption: z.string().max(2200).optional().nullable() }));
  return json({ media: await prisma.mediaAsset.update({ where: { id }, data: input }) });
});

export const DELETE = handle(async (_req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const asset = await prisma.mediaAsset.findFirst({ where: { id, brand: { ownerId: user.id } } });
  if (!asset) throw new HttpError(404, "Not found.", "not_found");
  await deleteMedia(asset.brandId, id);
  return json({ ok: true });
});
