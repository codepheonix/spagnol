/** The AI Brain's memory of one workspace, in six kinds. Retrieval is by shared wording, newest first on a tie. */
import { prisma, type BrainMemory, type Prisma } from "@sm/db";
import { z } from "zod";
import { AppError } from "./connections";
import { similarity } from "./similarity";

export const MEMORY_KINDS = { business: "Business memory", creative: "Creative memory", campaign: "Campaign memory", performance: "Performance memory", audience: "Audience memory", rejected: "Rejected content memory" } as const;
export type MemoryKind = keyof typeof MEMORY_KINDS;
export const memorySchema = z.object({ kind: z.enum(Object.keys(MEMORY_KINDS) as [MemoryKind, ...MemoryKind[]]), text: z.string().trim().min(3).max(1000) });

export async function remember(brandId: string, kind: MemoryKind, text: string, data: Record<string, unknown> = {}, ref?: { type: string; id: string }): Promise<BrainMemory> {
  return prisma.brainMemory.create({ data: { brandId, kind, text: text.slice(0, 1000), data: data as Prisma.InputJsonValue, refType: ref?.type, refId: ref?.id } });
}
async function owned(userId: string, brandId: string) { if (!(await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId }, select: { id: true } }))) throw new AppError("Workspace not found.", 404, "not_found"); }
export async function addMemory(userId: string, brandId: string, input: z.infer<typeof memorySchema>) { await owned(userId, brandId); return remember(brandId, input.kind, input.text, { by: "owner" }); }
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
