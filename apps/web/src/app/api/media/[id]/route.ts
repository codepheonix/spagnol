import { z } from "zod";
import { prisma } from "@sm/db";
import { deleteMedia } from "@sm/core";
import { getStorage } from "@sm/media";
import { apiUser, handle, json, parseJson, HttpError } from "@/lib/api";

/**
 * Streams the private object to the signed-in owner (preview). Answers byte ranges, which Safari and
 * iOS need to play video; `?download=1` saves the file instead of showing it.
 */
export const GET = handle(async (req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const asset = await prisma.mediaAsset.findFirst({ where: { id, brand: { ownerId: user.id } } });
  if (!asset) throw new HttpError(404, "Not found.", "not_found");
  const store = getStorage(), bytes = await store.get(asset.storageKey).catch(async (e) => { if (!(await store.exists(asset.storageKey).catch(() => true))) throw new HttpError(404, "This file is not in the media store of this server.", "file_missing"); throw e; });
  const download = new URL(req.url).searchParams.get("download") === "1";
  const ascii = asset.originalName.replace(/[^\x20-\x7e]+/g, "_").replace(/["\\]/g, "_");
  const headers: Record<string, string> = {
    "content-type": asset.mimeType,
    "cache-control": "private, max-age=3600",
    "accept-ranges": "bytes",
    "content-disposition": `${download ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(asset.originalName)}`,
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    const size = bytes.length;
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { ...headers, "content-range": `bytes */${size}` } });
    return new Response(new Uint8Array(bytes.subarray(start, end + 1)), { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) } });
  }
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "content-length": String(bytes.length) } });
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
