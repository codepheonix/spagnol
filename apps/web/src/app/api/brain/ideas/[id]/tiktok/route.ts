import { prisma } from "@sm/db";
import { tiktokPostText } from "@sm/core";
import { apiUser, handle, HttpError } from "@/lib/api";

/** The caption and hashtags of one TikTok idea as a text file, ready to paste. */
export const GET = handle(async (_req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const idea = await prisma.contentIdea.findFirst({ where: { id, brand: { ownerId: user.id } } });
  if (!idea) throw new HttpError(404, "Idea not found.", "not_found");
  const name = idea.title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "tiktok";
  return new Response(tiktokPostText(idea), { headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": `attachment; filename="${name}.txt"`, "cache-control": "no-store" } });
});
