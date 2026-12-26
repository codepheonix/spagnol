import { z } from "zod";
import { prisma } from "@sm/db";
import { nextForAssistant, submitAssistantAnswer } from "@sm/core";
import { HttpError, apiUser, handle, json, parseJson } from "@/lib/api";
/** The owner pastes the answer of a chat (Claude, ChatGPT, Gemini) for the open writing task of a run. The same checks follow as for any writer. */
export const POST = handle(async (req, { params }) => {
  const u = await apiUser(), id = (await params).id!, b = await parseJson(req, z.object({ taskId: z.string().min(1), answer: z.string().min(2).max(60_000), from: z.enum(["Claude", "ChatGPT", "Gemini", "another assistant"]) }));
  const c = await prisma.campaign.findFirst({ where: { id, brand: { ownerId: u.id } }, select: { brandId: true } }); if (!c) throw new HttpError(404, "Run not found.", "not_found");
  await submitAssistantAnswer(u.id, c.brandId, b.taskId, b.answer, `${b.from} (pasted)`);
  return json({ state: (await nextForAssistant(u.id, c.brandId, id, 8000)).state });
});
