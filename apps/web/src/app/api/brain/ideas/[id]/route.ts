import { decideIdea, decisionSchema } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Approve (schedules LinkedIn/Instagram, files TikTok in its folders) or reject an idea, with optional edits. */
export const POST = handle(async (req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  const idea = await decideIdea(user.id, id, await parseJson(req, decisionSchema));
  return json({ idea: { id: idea.id, status: idea.status, note: idea.note } });
});
