/**
 * Update 010 §6. Comparing models on what was measured, and saying how it was measured.
 *
 * An experiment is one model on one machine doing one task, with everything needed to repeat it. A comparison puts
 * experiments of the same task side by side, says where the conditions differ, and never names a winner: one task on
 * one machine does not show which model is better in general. Published figures are allowed beside our own, always
 * with their source, and the two are never mixed in one figure.
 */
import { prisma, type Prisma } from "@sm/db";
import { z } from "zod";
import { AppError } from "./connections";
import { audit } from "./audit";

const J = (v: unknown) => JSON.parse(JSON.stringify(v ?? null)) as Prisma.InputJsonValue;
const text = (max: number) => z.string().trim().min(1).max(max);
const run = z.object({ firstTokenSeconds: z.number().min(0).optional(), tokensPerSecond: z.number().min(0).optional(), promptTokensPerSecond: z.number().min(0).optional(), totalSeconds: z.number().min(0).optional(), tokens: z.number().int().min(0).optional(), toolCalls: z.number().int().min(0).optional(), correct: z.boolean().optional(), answer: z.string().max(2000).optional() });
export const experimentSchema = z.object({
  model: text(120), version: text(160), quantisation: text(40), fileMb: z.number().min(0).optional(), parameters: z.string().trim().max(60).optional(), activeParameters: z.string().trim().max(60).optional(), architecture: z.string().trim().max(120).optional(), licence: z.string().trim().max(120).optional(),
  hardware: text(200), os: text(160), backend: text(120), threads: z.number().int().min(1).max(512).optional(),
  task: text(60), taskKind: z.enum(["generation_speed", "tool_task", "reasoning", "coding", "italian", "document", "other"]), prompt: text(4000), expected: z.string().trim().max(400).optional(),
  contextTokens: z.number().int().min(1).optional(), sampling: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).default({}), tools: z.array(z.string().trim().max(60)).max(20).default([]),
  loadSeconds: z.number().min(0).optional(), peakMemoryMb: z.number().min(0).optional(),
  runs: z.array(run).min(1).max(50), measuredAt: z.string().datetime(),
  /** own_test: measured by this installation. published: a figure someone else published, with its source. */
  source: z.enum(["own_test", "published"]), sourceTitle: z.string().trim().max(200).optional(), sourceUrl: z.string().url().max(500).optional(), notes: z.string().trim().max(600).optional(),
}).superRefine((v, ctx) => { if (v.source === "published" && (!v.sourceUrl || !v.sourceTitle)) ctx.addIssue({ code: "custom", message: "A published figure needs the title and the link of its source." }); });
export type Experiment = z.infer<typeof experimentSchema>;

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2) : null; };
const of = (e: Experiment, k: "firstTokenSeconds" | "tokensPerSecond" | "promptTokensPerSecond" | "totalSeconds" | "toolCalls") => median(e.runs.map((r) => r[k]).filter((v): v is number => typeof v === "number"));
export interface ComparisonRow { model: string; version: string; quantisation: string; source: string; runs: number; loadSeconds: number | null; firstTokenSeconds: number | null; tokensPerSecond: number | null; totalSeconds: number | null; peakMemoryMb: number | null; fileMb: number | null; toolCalls: number | null; correct: string | null; measuredAt: string; sourceTitle: string | null }
export interface Comparison { task: string; taskKind: string; prompt: string; rows: ComparisonRow[]; comparable: boolean; differences: string[]; statements: string[]; cautions: string[] }

/** Puts experiments of one task side by side. Figures are medians of the runs recorded; a figure nobody measured stays empty. */
export function compareExperiments(list: Experiment[]): Comparison[] {
  const tasks = new Map<string, Experiment[]>(); for (const e of list) tasks.set(e.task, [...(tasks.get(e.task) ?? []), e]);
  return [...tasks.entries()].map(([task, es]) => {
    const differences: string[] = [], distinct = (label: string, f: (e: Experiment) => string, unavoidable = "") => { const v = [...new Set(es.map(f))]; if (v.length > 1) differences.push(`${label} differs: ${v.join(" / ")}.${unavoidable ? ` ${unavoidable}` : ""}`); return v.length > 1; };
    const blocking = [distinct("The prompt", (e) => e.prompt.slice(0, 80)), distinct("The machine", (e) => e.hardware), distinct("The program that ran the model", (e) => e.backend), distinct("The sampling settings", (e) => JSON.stringify(Object.entries(e.sampling).sort())), distinct("The context length", (e) => String(e.contextTokens ?? "not recorded")), distinct("The tools offered", (e) => e.tools.join(", ") || "none")].some(Boolean);
    distinct("The quantisation", (e) => e.quantisation, "Each model was run in the file its maker or the community publishes; the figures are for these files, not for the models at full precision.");
    if (es.some((e) => e.source === "published") && es.some((e) => e.source === "own_test")) differences.push("Some rows are our own measurements and some are published by others: they were not measured under the same conditions and are shown apart.");
    const rows: ComparisonRow[] = es.map((e) => { const judged = e.runs.filter((r) => typeof r.correct === "boolean"); return { model: e.model, version: e.version, quantisation: e.quantisation, source: e.source, runs: e.runs.length, loadSeconds: e.loadSeconds ?? null, firstTokenSeconds: of(e, "firstTokenSeconds"), tokensPerSecond: of(e, "tokensPerSecond"), totalSeconds: of(e, "totalSeconds"), peakMemoryMb: e.peakMemoryMb ?? null, fileMb: e.fileMb ?? null, toolCalls: of(e, "toolCalls"), correct: judged.length ? `${judged.filter((r) => r.correct).length} of ${judged.length}` : null, measuredAt: e.measuredAt.slice(0, 10), sourceTitle: e.sourceTitle ?? null }; });
    // Statements a script may use: each one carries how it was measured. Nothing is ranked.
    const statements = es.filter((e) => e.source === "own_test").flatMap((e) => { const tps = of(e, "tokensPerSecond"), ttf = of(e, "firstTokenSeconds"), judged = e.runs.filter((r) => typeof r.correct === "boolean"), where = `on ${e.hardware} with ${e.backend}`, n = `${e.runs.length} run${e.runs.length === 1 ? "" : "s"}, ${e.measuredAt.slice(0, 10)}`;
      return [tps !== null ? `${e.model} (${e.quantisation}) wrote ${tps.toFixed(1)} tokens a second ${where} (median of ${n}).` : "", ttf !== null ? `${e.model} (${e.quantisation}) took ${ttf.toFixed(1)} seconds to its first word ${where} (median of ${n}).` : "", e.peakMemoryMb ? `${e.model} (${e.quantisation}) used ${Math.round(e.peakMemoryMb)} MB of memory at its peak ${where} (${e.measuredAt.slice(0, 10)}).` : "",
        judged.length ? `On the task "${task}", ${e.model} (${e.quantisation}) answered correctly in ${judged.filter((r) => r.correct).length} of ${judged.length} run${judged.length === 1 ? "" : "s"} ${where} (${e.measuredAt.slice(0, 10)}).` : ""].filter(Boolean); });
    const cautions = ["One task on one machine does not show which model is better in general.", ...(es.some((e) => e.runs.length < 3) ? ["Fewer than three runs were recorded for some rows: treat those figures as a first reading, not a stable one."] : []), ...(blocking ? ["The conditions differ in ways that change the result (see the differences): these rows are shown side by side but are not a like-for-like comparison."] : [])];
    return { task, taskKind: es[0]!.taskKind, prompt: es[0]!.prompt, rows, comparable: !blocking, differences, statements, cautions };
  });
}

async function owned(userId: string, brandId: string) { const b = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId, archivedAt: null } }); if (!b) throw new AppError("Workspace not found.", 404, "not_found"); return b; }
/** Stores experiments as they were recorded. Our own measurements also become facts about the model, marked "our own test", so a script can use them with their conditions. */
export async function addExperiments(userId: string, brandId: string, input: unknown): Promise<{ added: number; facts: number }> {
  await owned(userId, brandId); const list = z.array(experimentSchema).min(1).max(40).parse(input); let added = 0, facts = 0;
  for (const e of list) {
    const key = `${e.model}|${e.quantisation}|${e.task}|${e.measuredAt}`.slice(0, 190);
    if (await prisma.modelExperiment.findUnique({ where: { brandId_key: { brandId, key } } })) continue;
    await prisma.modelExperiment.create({ data: { brandId, key, model: e.model, task: e.task, source: e.source, measuredAt: new Date(e.measuredAt), record: J(e) } }); added++;
  }
  const all = (await prisma.modelExperiment.findMany({ where: { brandId } })).map((x) => experimentSchema.parse(x.record));
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60), subjects = await prisma.techSubject.findMany({ where: { brandId } });
  for (const c of compareExperiments(all)) for (const [i, st] of c.statements.entries()) {
    const name = st.split(" (")[0]!, plain = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const s = subjects.filter((x) => x.kind === "model_family" && plain.includes(x.name.toLowerCase().replace(/[^a-z0-9]/g, ""))).sort((a, b) => b.name.length - a.name.length)[0] ?? subjects.find((x) => x.slug === "local-inference"); if (!s) continue;
    const key = `exp:${slug(c.task)}:${slug(st.slice(0, 80))}:${i}`.slice(0, 190);
    await prisma.techFact.upsert({ where: { brandId_key: { brandId, key } }, create: { brandId, subjectId: s.id, key, statement: st.slice(0, 600), kind: "own_test", sourceTitle: `Our own measurement, task "${c.task}"`, sourceUrl: "/continuous#experiments", observedAt: new Date() }, update: { statement: st.slice(0, 600), observedAt: new Date() } }); facts++;
  }
  await audit({ actorUserId: userId, brandId, action: "experiments.add", targetType: "Brand", targetId: brandId, details: { added } });
  return { added, facts };
}
export async function comparisonBoard(brandId: string): Promise<Comparison[]> {
  return compareExperiments((await prisma.modelExperiment.findMany({ where: { brandId }, orderBy: { measuredAt: "asc" } })).flatMap((x) => { const p = experimentSchema.safeParse(x.record); return p.success ? [p.data] : []; }));
}
