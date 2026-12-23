/**
 * What the app has really measured in video files, in words the planner and the writers can use.
 * Only footage the owner uploaded as owned or licensed is ever analysed (viral.ts and the worker do that).
 * Nothing here is inferred from a title: a reference that was not analysed contributes nothing.
 */
import { prisma } from "@sm/db";

interface Analysis { observed?: { format?: { seconds?: number; vertical?: boolean }; editing?: { shots?: number; averageShotSeconds?: number; cutsPer10s?: number; firstCutAt?: number | null }; hook?: { spoken?: string | null; onScreen?: string | null }; speech?: { wordsPerMinute?: number | null; speechShare?: number | null } | null; narrative?: { questions?: number; seconds?: Record<string, number> } | null; callsToAction?: Array<{ t: number; where: string; text: string }>; notMeasured?: string[] }; hypotheses?: Array<{ hypothesis: string; basis: string; confidence: string }> }
export interface FootageNote { id: string; title: string; rights: string; measured: string; ideas: string[] }

/** One line of measurements per analysed video, and the ideas the analyser drew from them (marked as ideas). */
export function describeAnalysis(title: string, raw: unknown): { measured: string; ideas: string[] } | null {
  const o = (raw as Analysis | null)?.observed; if (!o?.format?.seconds) return null;
  const e = o.editing ?? {}, parts = [`${Math.round(o.format.seconds)} s`, e.shots ? `${e.shots} shot${e.shots === 1 ? "" : "s"}` : "", e.averageShotSeconds ? `average shot ${e.averageShotSeconds} s` : "", e.firstCutAt ? `first cut at ${e.firstCutAt} s` : "",
    o.speech?.wordsPerMinute ? `${o.speech.wordsPerMinute} words a minute` : "", o.hook?.spoken ? `opens by saying “${o.hook.spoken.slice(0, 110)}”` : "", o.hook?.onScreen ? `first words on screen “${o.hook.onScreen.slice(0, 80)}”` : "",
    o.narrative?.questions ? `${o.narrative.questions} question${o.narrative.questions === 1 ? "" : "s"} asked aloud` : "", o.callsToAction?.length ? `asks the viewer to act at ${o.callsToAction[0]!.t} s (${o.callsToAction[0]!.where})` : ""].filter(Boolean);
  return { measured: `${title}: ${parts.join(", ")}.`, ideas: ((raw as Analysis).hypotheses ?? []).slice(0, 3).map((h) => `${h.hypothesis} (${h.basis}; confidence ${h.confidence})`) };
}
export async function footageNotes(brandId: string, limit = 4): Promise<FootageNote[]> {
  const rows = await prisma.videoReference.findMany({ where: { brandId, status: "analysed" }, orderBy: { updatedAt: "desc" }, take: limit });
  return rows.flatMap((r) => { const d = describeAnalysis(r.title || "Untitled video", r.analysis); return d ? [{ id: r.id, title: r.title, rights: r.rights, ...d }] : []; });
}
/** The paragraph given to a model. It says plainly what was measured and what is only an idea. */
export function footageBrief(notes: FootageNote[]): string {
  if (!notes.length) return "";
  return ["Videos this app analysed frame by frame (the workspace's own or licensed files; measurements, not opinions):", ...notes.map((n) => `- ${n.measured}`),
    ...(notes.some((n) => n.ideas.length) ? ["Ideas drawn from those measurements (not proof of why a video did well):", ...notes.flatMap((n) => n.ideas.map((i) => `- ${i}`))] : [])].join("\n");
}
