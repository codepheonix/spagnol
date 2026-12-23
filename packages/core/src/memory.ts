/** The AI Brain's memory of one workspace, in six kinds. Retrieval is by shared wording, newest first on a tie. */
import { prisma, type BrainMemory, type Prisma } from "@sm/db";
import { z } from "zod";
import { AppError } from "./connections";
import { firstSentence, similarity } from "./similarity";

export const MEMORY_KINDS = { business: "Business memory", creative: "Creative memory", campaign: "Campaign memory", performance: "Performance memory", audience: "Audience memory", rejected: "Rejected content memory" } as const;
export type MemoryKind = keyof typeof MEMORY_KINDS;
/** Why an owner turns a piece down. The reason is remembered and steers the next plan and the next check. */
export const REJECT_REASONS = { generic: "Generic", repetitive: "Repetitive", fabricated: "Contains something untrue", off_brand: "Not our style", language: "Poor language", visual: "The picture is not acceptable", unreadable: "Too small to read on a phone", same_again: "Too much like something already rejected", other: "Other" } as const;
export type RejectReason = keyof typeof REJECT_REASONS;
export const rejectReasonSchema = z.enum(Object.keys(REJECT_REASONS) as [RejectReason, ...RejectReason[]]);
export const memorySchema = z.object({ kind: z.enum(Object.keys(MEMORY_KINDS) as [MemoryKind, ...MemoryKind[]]), text: z.string().trim().min(3).max(1000), /** For a rejection: the wording that was refused, so later pieces are compared with it. */ wording: z.string().trim().max(3000).optional() });

export async function remember(brandId: string, kind: MemoryKind, text: string, data: Record<string, unknown> = {}, ref?: { type: string; id: string }): Promise<BrainMemory> {
  return prisma.brainMemory.create({ data: { brandId, kind, text: text.slice(0, 1000), data: data as Prisma.InputJsonValue, refType: ref?.type, refId: ref?.id } });
}
async function owned(userId: string, brandId: string) { if (!(await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId }, select: { id: true } }))) throw new AppError("Workspace not found.", 404, "not_found"); }
export async function addMemory(userId: string, brandId: string, input: z.infer<typeof memorySchema>) { await owned(userId, brandId); return remember(brandId, input.kind, input.text, { by: "owner", ...(input.kind === "rejected" && input.wording ? { text: input.wording, opening: firstSentence(input.wording) } : {}) }); }
export async function listMemory(userId: string, brandId: string) { await owned(userId, brandId); return prisma.brainMemory.findMany({ where: { brandId }, orderBy: { createdAt: "desc" }, take: 300 }); }
export async function forgetMemory(userId: string, id: string) {
  const m = await prisma.brainMemory.findFirst({ where: { id, brand: { ownerId: userId } } });
  if (!m) throw new AppError("Memory not found.", 404, "not_found");
  await prisma.brainMemory.delete({ where: { id } });
}
/** The memories that bear on a subject. Rejections always come along: they are rules, not suggestions. */
export async function recall(brandId: string, query: string, opts: { kinds?: MemoryKind[]; limit?: number } = {}): Promise<BrainMemory[]> {
  const all = await prisma.brainMemory.findMany({ where: { brandId, ...(opts.kinds ? { kind: { in: opts.kinds } } : {}) }, orderBy: { createdAt: "desc" }, take: 200 });
  return all.map((m, i) => ({ m, s: (m.kind === "rejected" ? 1 : 0) + similarity(query, m.text) - i * 0.001 })).sort((a, b) => b.s - a.s).slice(0, opts.limit ?? 8).map((x) => x.m);
}
