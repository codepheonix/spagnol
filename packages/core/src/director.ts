/**
 * The Creative Director's brief: decided before any script is written.
 * A brief says which references it rests on, what was seen in them, why that matters to this audience, what
 * we change, what we add, and why someone would follow. It names a production format, and a format that needs
 * footage we do not have is marked NEEDS FOOTAGE instead of being filled with a generic background.
 * The checks here are rules, not a model's opinion: a brief that claims a trend without a current reference,
 * or reports an experiment nobody ran, is held.
 */
import { prisma, type Prisma } from "@sm/db";
import { z } from "zod";
import { AppError } from "./connections";
import { AGENT_PLATFORMS } from "./agents";
import { RECENT_DAYS, type Figure } from "./discovery";

/** How a video is made. `scenes` are the engine's scene types that make it; an empty list means it is not built yet. */
export const PRODUCTION_FORMATS = {
  app_tutorial: { label: "Full-screen app tutorial", needs: "a screen recording of the app", scenes: ["clip"] },
  device_demo: { label: "Phone or desktop demonstration", needs: "a screen recording, shown inside a device", scenes: ["clip", "site"] },
  split_experiment: { label: "Split-screen experiment", needs: "the recorded runs being compared", scenes: ["term", "chart"] },
  showcase_3d: { label: "Interactive 3D showcase", needs: "a 3D model we made or are licensed to use", scenes: ["three"] },
  product_animation: { label: "Cinematic product animation", needs: "a 3D model we made or are licensed to use", scenes: ["three"] },
  workspace_footage: { label: "Real workspace footage", needs: "camera footage of the workspace", scenes: ["clip"] },
  hardware_demo: { label: "Hardware demonstration", needs: "camera footage of the hardware", scenes: ["clip"] },
  website_transformation: { label: "Website transformation", needs: "recordings marked Before: and After:", scenes: ["transform", "clip"] },
  software_comparison: { label: "Software comparison", needs: "a recorded run or screen recording of each tool", scenes: ["term", "chart", "clip"] },
  whiteboard: { label: "Technical whiteboard explanation", needs: "nothing but the facts being explained", scenes: ["paper"] },
  documentary: { label: "Documentary-style storytelling", needs: "camera footage and an interview", scenes: [] },
  coding_recording: { label: "Screen-recorded coding", needs: "a recorded session", scenes: ["term", "clip"] },
  presenter: { label: "Presenter or authorised creator footage", needs: "footage of a person who agreed to appear", scenes: ["clip"] },
  motion_type: { label: "Motion typography", needs: "nothing: chosen on purpose, never as a fallback", scenes: ["kinetic"] },
  annotated_recording: { label: "Annotated screen recording", needs: "a recorded session to annotate", scenes: ["term", "clip"] },
  data_chart: { label: "Chart of real measurements", needs: "measurements with their method and date", scenes: ["chart"] },
} as const;
export type ProductionFormat = keyof typeof PRODUCTION_FORMATS;
export const PRODUCTION_FORMAT_IDS = Object.keys(PRODUCTION_FORMATS) as [ProductionFormat, ...ProductionFormat[]];
/** Formats whose pictures are our own recordings of something that happened. They need a record of it. */
const NEEDS_EVIDENCE: ProductionFormat[] = ["split_experiment", "software_comparison", "data_chart"];
/** Formats that are made of footage somebody has to supply. */
const NEEDS_FILES: ProductionFormat[] = ["app_tutorial", "device_demo", "workspace_footage", "hardware_demo", "website_transformation", "documentary", "presenter"];
export const MIX_KINDS = { tutorial: "Educational tutorial", experiment: "Experiment or comparison", demo: "Visually impressive demonstration", news: "Emerging technology and news", commercial: "Direct commercial content" } as const;
export const SERIES_DEFAULT = ["iGerald AI Lab", "iGerald Tests", "AI Without the Cloud", "Open Source of the Week", "Build It With iGerald", "3D in Real Time", "Tech Explained", "Automation in Practice"];
export const PILLARS_DEFAULT = ["Artificial intelligence", "Local LLMs", "Hermes Agent and AI agents", "Open-source software", "AI model comparisons", "Standard and abliterated model evaluations", "AI hardware and workstation comparisons", "Web development", "Mobile application development", "Interactive 3D configurators", "Blender and real-time 3D", "WebGL and Three.js", "Business automation", "Productivity software", "Emerging technology", "Practical tutorials", "Technology experiments", "Website transformations", "AI for Italian SMEs", "Software engineering behind the scenes"];
/** How far automation may go. Publishing stays off until the owner switches it on for approved categories. */
export const LEVELS = ["Research only", "Research and concepts", "Research, concepts and drafts", "Drafts, scheduled after your approval", "Automatic publishing of categories you approved"] as const;

const edition = z.object({ hook: z.string().trim().min(4).max(200), title: z.string().trim().max(120).default(""), description: z.string().trim().max(2200).default(""), hashtags: z.array(z.string().trim().regex(/^#?[\p{L}\p{N}_]{2,40}$/u)).max(12).default([]), cta: z.string().trim().max(160).default(""), script: z.array(z.string().trim().min(2).max(400)).max(14).default([]) });
export const briefSchema = z.object({
  title: z.string().trim().min(4).max(140),
  series: z.string().trim().max(60).default(""), pillar: z.string().trim().max(60).default(""),
  mix: z.enum(Object.keys(MIX_KINDS) as [keyof typeof MIX_KINDS, ...(keyof typeof MIX_KINDS)[]]),
  platform: z.enum(AGENT_PLATFORMS), format: z.enum(PRODUCTION_FORMAT_IDS),
  /** Research items this idea rests on. */
  references: z.array(z.string().min(1)).max(8).default([]),
  claimsTrend: z.boolean().default(false),
  observed: z.string().trim().max(700).default(""), relevance: z.string().trim().max(500).default(""), changed: z.string().trim().max(500).default(""), addedValue: z.string().trim().max(500).default(""), whyFollow: z.string().trim().max(400).default(""),
  /** What was really measured or run for this piece: the claim, the number, how and when. */
  evidence: z.array(z.object({ claim: z.string().trim().min(4).max(240), value: z.string().trim().max(80).default(""), method: z.string().trim().min(4).max(300), measuredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}/), record: z.string().trim().max(200).default("") })).max(20).default([]),
  /** Footage or assets the format uses and that are in hand. */
  footage: z.array(z.string().trim().min(2).max(160)).max(12).default([]),
  editions: z.object({ en: edition.optional(), it: edition.optional() }).default({}),
});
export type CreativeBrief = z.infer<typeof briefSchema>;
export interface BriefCheck { rule: string; ok: boolean; detail: string }
interface RefRow { id: string; kind: string; title: string; publishedAt: Date | null; figures: unknown }

/** The rules a brief must pass before a script is written. Nothing here asks a model. */
export function checkBrief(b: CreativeBrief, refs: RefRow[], now = new Date()): { state: "ready" | "held" | "needs_footage" | "not_built"; checks: BriefCheck[] } {
  const f = PRODUCTION_FORMATS[b.format], checks: BriefCheck[] = [];
  const current = refs.filter((r) => r.kind === "social" && r.publishedAt && now.getTime() - r.publishedAt.getTime() <= RECENT_DAYS * 86_400_000 && ((r.figures as Figure[] | null) ?? []).length > 0);
  checks.push({ rule: "References", ok: refs.length > 0, detail: refs.length ? `${refs.length} reference${refs.length === 1 ? "" : "s"} on file.` : "No research item is attached. An idea without a reference cannot say what it learned from." });
  checks.push({ rule: "Trend claim", ok: !b.claimsTrend || current.length > 0, detail: !b.claimsTrend ? "The piece does not claim anything is trending." : current.length ? `Backed by ${current.length} reference${current.length === 1 ? "" : "s"} from the last ${RECENT_DAYS} days with public figures.` : `It says something is trending, but no attached reference is from the last ${RECENT_DAYS} days with a public figure. An article or an old success is not a trend.` });
  const needEv = NEEDS_EVIDENCE.includes(b.format) || b.mix === "experiment";
  checks.push({ rule: "Experiment was run", ok: !needEv || b.evidence.length > 0, detail: !needEv ? "No experiment is reported." : b.evidence.length ? `${b.evidence.length} measured result${b.evidence.length === 1 ? "" : "s"}, each with its method and date.` : "This format reports a test, and no measurement is recorded. Run the test first; results are never written from memory." });
  checks.push({ rule: "Adaptation", ok: !refs.length || [b.observed, b.changed, b.addedValue, b.whyFollow].every((x) => x.length >= 20), detail: "What was observed, what we change, what we add and why someone would follow must each be said in a sentence." });
  const eds = (["en", "it"] as const).filter((l) => b.editions[l]);
  checks.push({ rule: "Language editions", ok: eds.length === 2 && b.editions.en!.hook.toLowerCase() !== b.editions.it!.hook.toLowerCase(), detail: eds.length === 2 ? "English and Italian editions, each with its own hook." : `Only ${eds.length ? eds.join(", ") : "no"} edition is written. Every video concept needs both.` });
  const built = f.scenes.length > 0, missing = NEEDS_FILES.includes(b.format) && b.footage.length === 0;
  checks.push({ rule: "Production format", ok: built && !missing, detail: !built ? `"${f.label}" is not built yet.` : missing ? `NEEDS FOOTAGE: "${f.label}" needs ${f.needs}, and none is attached. It will not be replaced by a generic background.` : `"${f.label}" can be made with what is in hand.` });
  const held = checks.some((c) => !c.ok);
  return { state: !built ? "not_built" : missing ? "needs_footage" : held ? "held" : "ready", checks };
}

/** Two editions of one idea must not land on the same account close together. */
export function editionClash(planned: Array<{ ideaId: string; accountId: string; language: string; at: Date }>, next: { ideaId: string; accountId: string; language: string; at: Date }, hours = 48): string | null {
  const hit = planned.find((p) => p.ideaId === next.ideaId && p.accountId === next.accountId && p.language !== next.language && Math.abs(p.at.getTime() - next.at.getTime()) < hours * 3_600_000);
  return hit ? `The ${hit.language === "en" ? "English" : "Italian"} edition of this idea is already planned for this account within ${hours} hours. The same audience would see it twice: choose another account or another day.` : null;
}

export async function saveProposal(brandId: string, raw: unknown) {
  const b = briefSchema.parse(raw);
  const refs = b.references.length ? await prisma.researchItem.findMany({ where: { brandId, id: { in: b.references } } }) : [];
  if (refs.length !== b.references.length) throw new AppError("A reference in this idea does not belong to this workspace.", 400, "bad_reference");
  const review = checkBrief(b, refs);
  const idea = await prisma.contentIdea.create({ data: { brandId, status: "proposed", title: b.title, hook: b.editions.en?.hook ?? b.editions.it?.hook ?? "", platforms: [b.platform], reasoning: b.relevance, sourceUrls: refs.map((r) => r.url), brief: { ...b, review } as unknown as Prisma.InputJsonValue } });
  // The research item now says where it was used: no more "Research item used: none".
  for (const r of refs) await prisma.researchItem.update({ where: { id: r.id }, data: { adaptation: `Used in “${b.title}”: ${b.changed}`.slice(0, 500), relevance: b.relevance.slice(0, 500) || undefined } });
  return { idea, review };
}
export async function listProposals(brandId: string) {
  return (await prisma.contentIdea.findMany({ where: { brandId }, orderBy: { createdAt: "desc" }, take: 200 })).filter((r) => r.brief !== null);
}

/** How alike two videos look, from fingerprints of frames sampled along each (0 = nothing alike, 1 = the same pictures in the same order). */
export function frameSimilarity(a: string[], b: string[]): number {
  const n = Math.min(a.length, b.length); if (!n) return 0;
  const bits = (x: string, y: string) => { let d = 0; for (let i = 0; i < Math.min(x.length, y.length); i++) { let v = parseInt(x[i]!, 16) ^ parseInt(y[i]!, 16); while (v) { d += v & 1; v >>= 1; } } return d; };
  let sum = 0;
  for (let i = 0; i < n; i++) { const p = a[Math.floor((i * a.length) / n)]!, q = b[Math.floor((i * b.length) / n)]!; sum += 1 - bits(p, q) / (Math.min(p.length, q.length) * 4); }
  // Two unrelated pictures already agree on about half their bits, so the scale starts there.
  return +Math.max(0, (sum / n - 0.5) * 2).toFixed(3);
}
