/**
 * An outside assistant as the writer (Update 017). The owner's Claude or ChatGPT answers the same questions, with the same
 * rules and the same checks, that a model called by the app would get. The app never calls the assistant: the assistant
 * asks for the next question and hands in its answer (over the Model Context Protocol), or the owner copies the question
 * and pastes the answer on the generation's page. Nothing here publishes: every piece still waits for the owner.
 */
import { prisma, type Prisma } from "@sm/db";
import { AppError } from "./connections";
import { audit } from "./audit";
import { parseJson, saveCampaignAnswer } from "./campaign";

export interface AssistantTaskView { task_id: string; step: string; about: string; instructions: string; request: string }
export interface AssistantState { campaign_id: string; state: "write" | "wait" | "making" | "finished" | "stopped"; task: AssistantTaskView | null; pieces: Array<{ number: number; item_id: string; platform: string; format: string; language: string; status: string; subject: string }>; next: string; error: string | null }

const about = (step: string, index: Map<number, string>) => { const m = /^item(\d+)(\.fix)?$/.exec(step); return m ? `${m[2] ? "Correct" : "Write"} piece ${m[1]}${index.get(Number(m[1])) ? ` (${index.get(Number(m[1]))})` : ""}` : /^plan/.test(step) ? "Plan the pieces: choose the subject and the idea of each" : /^lesson/.test(step) ? "Plan the lesson before it is written" : step === "lineup" ? "Read which pieces the owner asked for" : `Step ${step}`; };

/** Where a run stands for its writer. Without an id: the newest run of the workspace that an assistant writes. */
export async function assistantState(ownerId: string, brandId: string, campaignId?: string | null): Promise<AssistantState | null> {
  const c = await prisma.campaign.findFirst({ where: { ...(campaignId ? { id: campaignId } : { aiProvider: "assistant" }), brandId, brand: { ownerId } }, orderBy: { createdAt: "desc" }, include: { items: { orderBy: { index: "asc" } }, tasks: { where: { status: "open" }, orderBy: { createdAt: "asc" }, take: 1 } } });
  if (!c) { if (campaignId) throw new AppError("That run was not found in this workspace.", 404, "not_found"); return null; }
  const pieces = c.items.map((i) => ({ number: i.index + 1, item_id: i.id, platform: i.platform, format: i.format, language: i.language, status: i.status, subject: ((i.brief as { subject?: string } | null)?.subject ?? "").slice(0, 160) }));
  const working = c.status === "planning" || c.status === "writing", t = working ? c.tasks[0] : undefined;
  const state = t ? "write" : working ? "wait" : c.status === "producing" ? "making" : c.status === "review" ? "finished" : "stopped";
  const next = { write: "Write the answer yourself, following the instructions exactly, and hand it in with write_submit.", wait: "The app is checking your last answer. Call write_next again in a few seconds.", making: "Everything is written. The app is making the pictures and videos; this takes some minutes. Use the status tool to follow it.", finished: "Finished. The pieces that passed the checks wait for the owner, who approves them in the app.", stopped: "This run stopped. See the error." }[state];
  return { campaign_id: c.id, state, pieces, next, error: c.error, task: t ? { task_id: t.id, step: t.step, about: about(t.step, new Map(pieces.map((p) => [p.number, `${p.platform}, ${p.format}, ${p.language}`]))), instructions: t.system, request: t.user } : null };
}

/** Takes one answer. It must be JSON; whether it is good is decided by the same checks as any other writer's, which may ask for one correction. */
export async function submitAssistantAnswer(ownerId: string, brandId: string, taskId: string, answer: unknown, by: string, sources?: unknown): Promise<{ campaignId: string; step: string }> {
  const t = await prisma.assistantTask.findFirst({ where: { id: taskId, brandId, campaign: { brand: { ownerId } } }, include: { campaign: { select: { status: true } } } });
  if (!t) throw new AppError("That writing task was not found in this workspace.", 404, "not_found");
  if (t.status !== "open") throw new AppError("This task was already answered. Ask for the next one.", 409, "task_answered");
  if (!["planning", "writing"].includes(t.campaign.status)) throw new AppError("This run is no longer being written.", 409, "campaign_state");
  const text = typeof answer === "string" ? answer : JSON.stringify(answer ?? null);
  if (text.length > 60_000) throw new AppError("The answer is too long.", 422, "answer_too_long");
  let parsed: unknown = null; try { parsed = parseJson(text); } catch { /* said below */ }
  if (!parsed || typeof parsed !== "object") throw new AppError("The answer must be one JSON object in the shape the instructions give, and nothing else. The task is still open: correct it and hand it in again.", 422, "answer_not_json");
  // Sources are opened and read before the answer counts: when one cannot be read the task stays open.
  const piece = /^item(\d+)/.exec(t.step);
  if (sources && Array.isArray(sources) && sources.length && piece) {
    const { checkSources, drawnFigures } = await import("./source-check"), read = await checkSources(sources, drawnFigures(parsed)), item = await prisma.campaignItem.findFirst({ where: { campaignId: t.campaignId, index: Number(piece[1]) - 1 } });
    if (item) { const brief = item.brief as { sources?: Array<{ url: string }> }; await prisma.campaignItem.update({ where: { id: item.id }, data: { brief: { ...brief, sources: [...(brief.sources ?? []).filter((o) => !read.some((r) => r.url === o.url)), ...read].slice(-8) } as unknown as Prisma.InputJsonValue } }); }
  }
  const name = by.replace(/[^\p{L}\p{N} ._()-]/gu, "").trim().slice(0, 60) || "assistant", now = new Date();
  const mine = await prisma.assistantTask.updateMany({ where: { id: t.id, status: "open" }, data: { status: "answered", answeredBy: name, answeredAt: now } });
  if (!mine.count) throw new AppError("This task was already answered. Ask for the next one.", 409, "task_answered");
  await saveCampaignAnswer(t.campaignId, t.step, text, name, now.getTime() - t.createdAt.getTime(), "assistant");
  await audit({ actorUserId: ownerId, brandId, action: "assistant.answer", targetType: "Campaign", targetId: t.campaignId, details: { step: t.step, by: name } });
  return { campaignId: t.campaignId, step: t.step };
}

/** Waits a little for the app to check an answer, so that the assistant gets its next question in the same call. */
export async function nextForAssistant(ownerId: string, brandId: string, campaignId: string, waitMs = 12_000): Promise<AssistantState> {
  const until = Date.now() + waitMs;
  for (;;) { const s = (await assistantState(ownerId, brandId, campaignId))!; if (s.state !== "wait" || Date.now() >= until) return s; await new Promise((r) => setTimeout(r, 700)); }
}

/** The question as one text to paste into any chat. */
export const pasteText = (t: AssistantTaskView) => `${t.instructions}\n\n----------\n\n${t.request}\n\n----------\n\nAnswer with the JSON object only.`;
