/**
 * AI Video Studio: a prompt (with optional @tags) becomes a validated production plan of N variants
 * (hooks, scenes, subtitles, call to action, captions, hashtags, suggested times), each rendered by the
 * free template engine, checked, and placed in the Approval Centre. Approving a variant schedules one
 * post per chosen account through the existing publishing queue; nothing is published by this file.
 */
import { z } from "zod";
import { prisma, type Prisma, type VideoProject, type VideoVariant } from "@sm/db";
import { AppError } from "./connections";
import { getAiConfig } from "./settings";
import { complete } from "./ai-providers";
import { enqueue, PermanentJobError } from "./queue";
import { audit, notify } from "./audit";
import { createMediaFromBytes } from "./media";
import { jsonBlocks } from "./brain";
import { createPost, schedulePost } from "./posts";
import { FORMAT_SIZE, probeVideo, renderTemplateVideo, type VideoFormat } from "./video-template";

export const MAX_VARIANTS = 5;
const FORMATS = Object.keys(FORMAT_SIZE) as VideoFormat[];

// ---------------------------------------------------------------------------------------------
// Prompt tags
// ---------------------------------------------------------------------------------------------

export interface StudioOptions { language: "it" | "en"; durationSec: number; format: VideoFormat; variants: number; style: string; goal: string | null; audience: string | null; voice: string | null; platforms: string[] }
export interface ParsedPrompt { text: string; tags: Record<string, string[]>; options: StudioOptions }

const LANG: Record<string, "it" | "en"> = { it: "it", ita: "it", italian: "it", italiano: "it", en: "en", eng: "en", english: "en", inglese: "en" };

/** Reads @key:value tags (any order, repeatable) and leaves the rest as the natural-language brief. */
export function parsePrompt(raw: string, defaults: Partial<StudioOptions> = {}): ParsedPrompt {
  const tags: Record<string, string[]> = {};
  const text = String(raw ?? "").replace(/(^|\s)@([a-z]+):([^\s@]+)/gi, (_m, pre: string, k: string, v: string) => {
    (tags[k.toLowerCase()] ??= []).push(v.trim());
    return pre;
  }).replace(/\s+/g, " ").trim();
  const one = (k: string) => tags[k]?.[tags[k]!.length - 1];
  const dur = Number(String(one("duration") ?? "").replace(/s(ec(onds?)?)?$/i, ""));
  const fmt = one("format") as VideoFormat | undefined;
  const nVar = Number(one("variants"));
  const options: StudioOptions = {
    language: LANG[(one("language") ?? "").toLowerCase()] ?? defaults.language ?? "it",
    durationSec: Number.isFinite(dur) && dur >= 5 && dur <= 120 ? Math.round(dur) : (defaults.durationSec ?? 30),
    format: fmt && FORMATS.includes(fmt) ? fmt : (defaults.format ?? "9:16"),
    variants: Number.isInteger(nVar) && nVar >= 1 ? Math.min(MAX_VARIANTS, nVar) : (defaults.variants ?? 3),
    style: (one("style") ?? defaults.style ?? "premium technology, cinematic, modern").replace(/-/g, " "),
    goal: one("goal")?.replace(/-/g, " ") ?? defaults.goal ?? null,
    audience: one("audience")?.replace(/-/g, " ") ?? defaults.audience ?? null,
    voice: one("voice")?.replace(/-/g, " ") ?? defaults.voice ?? null,
    platforms: (tags.platform ?? defaults.platforms ?? ["instagram", "tiktok"]).map((p) => p.toLowerCase()),
  };
  return { text, tags, options };
}

// ---------------------------------------------------------------------------------------------
// Plan (AI)
// ---------------------------------------------------------------------------------------------

const txt = (max: number) => z.preprocess((v) => (v == null ? "" : String(v).slice(0, max)), z.string());
const sceneSchema = z.object({ title: z.preprocess((v) => String(v ?? "").slice(0, 90), z.string().min(1)), subtitle: txt(400), seconds: z.preprocess((v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(60, n) : 6; }, z.number()) });
const variantSchema = z.object({
  angle: txt(120),
  hook: z.preprocess((v) => String(v ?? "").slice(0, 140), z.string().min(3)),
  script: txt(2000),
  scenes: z.preprocess((v) => (Array.isArray(v) ? v.slice(0, 5) : []), z.array(z.unknown())).transform((a) => a.map((s) => sceneSchema.safeParse(s)).filter((r) => r.success).map((r) => r.data!)),
  cta: z.preprocess((v) => String(v ?? "").slice(0, 90), z.string().min(2)),
  ctaSub: txt(90),
  captionInstagram: txt(2200),
  captionTiktok: txt(2200),
  hashtags: z.preprocess((v) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\s,]+/) : []), z.array(z.unknown())).transform((a) => a.map((h) => String(h).trim()).filter(Boolean).map((h) => (h.startsWith("#") ? h : `#${h}`)).map((h) => h.replace(/[^\p{L}\p{N}_#]/gu, "")).filter((h) => h.length > 1).slice(0, 15)),
});
const timeSchema = z.object({ platform: txt(30), weekday: z.number().int().min(1).max(7), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), why: txt(200) });
export type PlannedVariant = z.infer<typeof variantSchema>;
export interface StudioPlan { variants: PlannedVariant[]; bestTimes: Array<z.infer<typeof timeSchema>> }

export function parseStudioPlan(answer: string, wanted: number): StudioPlan {
  const fences = [...answer.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]!).reverse();
  for (const c of [...fences, answer, ...jsonBlocks(answer)]) {
    let data: unknown;
    try { data = JSON.parse(c); } catch { continue; }
    const raw = (data as { variants?: unknown })?.variants;
    if (!Array.isArray(raw)) continue;
    const variants = raw.map((v) => variantSchema.safeParse(v)).filter((r) => r.success).map((r) => r.data!).filter((v) => v.scenes.length > 0).slice(0, wanted);
    const bt = (data as { bestTimes?: unknown }).bestTimes;
    const bestTimes = (Array.isArray(bt) ? bt : []).map((t) => timeSchema.safeParse(t)).filter((r) => r.success).map((r) => r.data!).slice(0, 14);
    if (variants.length) return { variants, bestTimes };
  }
  throw new AppError("The AI answer did not contain a usable video plan.", 502, "studio_bad_plan");
}

function studioPrompt(brand: { name: string; websiteUrl: string | null }, p: ParsedPrompt): { system: string; user: string } {
  const o = p.options;
  const lang = o.language === "it" ? "Italian (natural, correct Italian with accents)" : "English";
  const sceneCount = o.durationSec <= 15 ? 2 : o.durationSec <= 45 ? 3 : 4;
  const system = [
    `You are the creative team of ${brand.name}${brand.websiteUrl ? ` (${brand.websiteUrl})` : ""}: strategist, script writer and creative director for short vertical videos.`,
    "Write original content only. Do not invent statistics, prices, client names, testimonials, awards or guarantees. Prefer qualitative claims; if you use a number it must be common knowledge and phrased cautiously.",
    `Every on-screen word must be in ${lang}. Keep titles short (max 6 words) and subtitles conversational.`,
    "Answer with ONE JSON object and nothing else.",
  ].join("\n");
  const user = [
    `Brief: ${p.text || "Promote the business."}`,
    `Make ${o.variants} genuinely different variants (different hook style and angle each: e.g. question, bold statement, mistake-to-avoid, mini-story).`,
    `Video: ${o.durationSec} seconds, ${o.format}, style: ${o.style}.${o.goal ? ` Goal: ${o.goal}.` : ""}${o.audience ? ` Audience: ${o.audience}.` : ""}${o.voice ? ` Voice: ${o.voice}.` : ""}`,
    `Each variant: a hook for the first 3 seconds (max 12 words), exactly ${sceneCount} scenes (title max 6 words + one subtitle sentence of 12–22 words + seconds), a call to action (max 7 words) with a short line under it, an Instagram caption and a TikTok caption (with a question or call to action, no hashtags inside), 5–10 hashtags, and the full script as narration text.`,
    `Platforms: ${o.platforms.join(", ")}. Also suggest posting times for them (weekday 1=Monday…7=Sunday, 24h time, Europe/Rome) with a one-line reason; say they are suggestions, not measured results.`,
    'JSON shape: {"variants":[{"angle":"","hook":"","script":"","scenes":[{"title":"","subtitle":"","seconds":7}],"cta":"","ctaSub":"","captionInstagram":"","captionTiktok":"","hashtags":["#…"]}],"bestTimes":[{"platform":"instagram","weekday":2,"time":"18:30","why":""}]}',
  ].join("\n");
  return { system, user };
}

// ---------------------------------------------------------------------------------------------
// Create, plan job, render job
// ---------------------------------------------------------------------------------------------

export const createProjectSchema = z.object({
  brandId: z.string().min(1),
  prompt: z.string().trim().min(5).max(4000),
  /** Optional storyboard: a plan in the same JSON shape the AI writes. When given, no AI is called. */
  storyboard: z.string().max(60_000).optional(),
});

async function ownedBrand(userId: string, brandId: string) {
  const b = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId, archivedAt: null } });
  if (!b) throw new AppError("Workspace not found.", 404, "not_found");
  return b;
}

export async function createVideoProject(userId: string, input: z.infer<typeof createProjectSchema>): Promise<VideoProject> {
  const brand = await ownedBrand(userId, input.brandId);
  const parsed = parsePrompt(input.prompt, { language: brand.locale === "en" ? "en" : "it" });
  const storyboard = input.storyboard?.trim() ? parseStudioPlan(input.storyboard, parsed.options.variants) : null;
  const cfg = storyboard ? null : await getAiConfig();
  if (!storyboard && !cfg?.model) throw new AppError("Set up an AI provider and model in Settings → AI drafts first, or paste a storyboard.", 412, "ai_missing");
  const running = await prisma.videoProject.count({ where: { brandId: brand.id, status: { in: ["planning", "rendering"] } } });
  if (running >= 2) throw new AppError("Two video projects are already being made for this workspace. Wait for one to finish.", 429, "studio_busy");
  const project = await prisma.videoProject.create({
    data: { brandId: brand.id, createdById: userId, prompt: input.prompt, tags: parsed.tags as Prisma.InputJsonValue, options: parsed.options as unknown as Prisma.InputJsonValue, status: "planning", aiProvider: cfg?.provider ?? "storyboard", aiModel: cfg?.model ?? "your storyboard" },
  });
  await audit({ actorUserId: userId, brandId: brand.id, action: "studio.project_created", targetType: "video_project", targetId: project.id, details: { variants: parsed.options.variants, durationSec: parsed.options.durationSec, format: parsed.options.format, storyboard: Boolean(storyboard) } });
  if (storyboard) await startRendering(project.id, brand.id, storyboard);
  else await enqueue("studio_plan", { projectId: project.id }, { dedupeKey: `studio_plan:${project.id}`, brandId: brand.id, maxAttempts: 2 });
  return project;
}

async function failProject(id: string, message: string) {
  const p = await prisma.videoProject.update({ where: { id }, data: { status: "failed", error: message.slice(0, 500), finishedAt: new Date() } });
  await notify({ brandId: p.brandId, level: "warning", title: "Video project failed", body: message, link: "/studio" });
}

export async function studioPlanJob(projectId: string) {
  const p = await prisma.videoProject.findUnique({ where: { id: projectId }, include: { brand: true } });
  if (!p || p.status !== "planning") return { skipped: true };
  const cfg = await getAiConfig();
  if (!cfg?.model) { await failProject(p.id, "No AI provider is set up."); throw new PermanentJobError("no ai"); }
  const parsed = parsePrompt(p.prompt);
  parsed.options = p.options as unknown as StudioOptions;
  const { system, user } = studioPrompt(p.brand, parsed);
  let answer: string;
  try {
    answer = await complete(cfg, { system, user, maxTokens: 6000, timeoutMs: 200_000 });
  } catch (err) {
    await failProject(p.id, `The AI did not answer: ${(err as Error).message}`);
    throw new PermanentJobError((err as Error).message);
  }
  let plan: StudioPlan;
  try {
    plan = parseStudioPlan(answer, parsed.options.variants);
  } catch (err) {
    await prisma.videoProject.update({ where: { id: p.id }, data: { plan: { rawAnswer: answer.slice(0, 20_000) } as Prisma.InputJsonValue } });
    await failProject(p.id, (err as Error).message);
    throw new PermanentJobError((err as Error).message);
  }
  return startRendering(p.id, p.brandId, plan);
}

/** Saves the plan as variants and queues one render job per variant. */
async function startRendering(projectId: string, brandId: string, plan: StudioPlan) {
  const p = { id: projectId, brandId };
  await prisma.$transaction([
    prisma.videoProject.update({ where: { id: p.id }, data: { status: "rendering", plan: plan as unknown as Prisma.InputJsonValue } }),
    ...plan.variants.map((v, i) => prisma.videoVariant.create({
      data: { projectId: p.id, brandId: p.brandId, index: i, theme: i % 3, angle: v.angle, hook: v.hook, script: v.script, scenes: v.scenes as unknown as Prisma.InputJsonValue, cta: v.cta, ctaSub: v.ctaSub || null, captions: { instagram: v.captionInstagram, tiktok: v.captionTiktok } as Prisma.InputJsonValue, hashtags: v.hashtags, suggestedTimes: plan.bestTimes as unknown as Prisma.InputJsonValue, status: "queued" },
    })),
  ]);
  const variants = await prisma.videoVariant.findMany({ where: { projectId: p.id }, orderBy: { index: "asc" } });
  // One render per job, a little apart, so each gets a server of its own.
  for (const v of variants) await enqueue("studio_render", { variantId: v.id }, { dedupeKey: `studio_render:${v.id}`, brandId: p.brandId, maxAttempts: 2, runAt: new Date(Date.now() + v.index * 5_000) });
  return { variants: variants.length };
}

export interface QcReport { ok: boolean; checks: Array<{ name: string; ok: boolean; detail: string }> }

export function qualityChecks(probe: Awaited<ReturnType<typeof probeVideo>>, expected: { w: number; h: number; durationSec: number }, v: { hook: string; scenes: Array<{ title: string; subtitle: string }>; cta: string }): QcReport {
  const checks = [
    { name: "plays", ok: probe.ok, detail: probe.errors[0] ?? "decoded from start to end without errors" },
    { name: "size", ok: probe.width === expected.w && probe.height === expected.h, detail: `${probe.width}×${probe.height} (expected ${expected.w}×${expected.h})` },
    { name: "length", ok: probe.durationSec !== null && Math.abs(probe.durationSec - expected.durationSec) <= 0.5, detail: `${probe.durationSec?.toFixed(2) ?? "?"} s (expected ${expected.durationSec} s)` },
    { name: "video stream", ok: probe.video, detail: probe.video ? "present" : "missing" },
    { name: "audio stream", ok: probe.audio, detail: probe.audio ? "present (ambient tone, no voice)" : "missing" },
    { name: "text", ok: [v.hook, v.cta, ...v.scenes.map((s) => s.title)].every((t) => t.trim().length > 0) && v.scenes.every((s) => s.title.length <= 90), detail: "hook, scene titles and call to action are present and short enough" },
  ];
  return { ok: checks.every((c) => c.ok), checks };
}

export async function studioRenderJob(variantId: string) {
  const v = await prisma.videoVariant.findUnique({ where: { id: variantId }, include: { project: { include: { brand: true } } } });
  if (!v || !["queued", "rendering"].includes(v.status)) return { skipped: true };
  const opts = v.project.options as unknown as StudioOptions;
  await prisma.videoVariant.update({ where: { id: v.id }, data: { status: "rendering", startedAt: new Date() } });
  const scenes = v.scenes as unknown as Array<{ title: string; subtitle: string; seconds: number }>;
  const site = v.project.brand.websiteUrl?.replace(/^https?:\/\//, "").replace(/\/$/, "") ?? null;
  try {
    const r = await renderTemplateVideo({ format: opts.format, durationSec: opts.durationSec, brandName: v.project.brand.name, website: site, hook: v.hook, scenes: scenes.map((s) => ({ title: s.title, subtitles: [s.subtitle], seconds: s.seconds })), cta: v.cta, ctaSub: v.ctaSub, theme: v.theme });
    await prisma.videoVariant.update({ where: { id: v.id }, data: { status: "quality_check" } });
    const probe = await probeVideo(r.video);
    const qc = qualityChecks(probe, { w: r.width, h: r.height, durationSec: r.durationSec }, { hook: v.hook, scenes, cta: v.cta });
    const slug = v.hook.normalize("NFKD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "video";
    const media = await createMediaFromBytes({ brandId: v.brandId, filename: `${slug}-v${v.index + 1}.mp4`, mimeType: "video/mp4", bytes: r.video, altText: v.hook });
    const thumb = await createMediaFromBytes({ brandId: v.brandId, filename: `${slug}-v${v.index + 1}-thumb.jpg`, mimeType: "image/jpeg", bytes: r.thumbnail, altText: `Thumbnail: ${v.hook}` });
    if (media.status !== "ready") throw new Error(media.error ?? "The video could not be stored.");
    // The upload check does not read MP4 headers; the quality check did.
    await prisma.mediaAsset.update({ where: { id: media.id }, data: { width: probe.width, height: probe.height, ...(probe.durationSec !== null ? { durationMs: Math.round(probe.durationSec * 1000) } : {}) } });
    await prisma.videoVariant.update({ where: { id: v.id }, data: { status: qc.ok ? "awaiting_approval" : "failed", qc: qc as unknown as Prisma.InputJsonValue, mediaId: media.id, thumbnailMediaId: thumb.status === "ready" ? thumb.id : null, renderMs: r.ms, error: qc.ok ? null : `Quality check failed: ${qc.checks.filter((c) => !c.ok).map((c) => c.name).join(", ")}`, finishedAt: new Date() } });
  } catch (err) {
    await prisma.videoVariant.update({ where: { id: v.id }, data: { status: "failed", error: (err as Error).message.slice(0, 500), finishedAt: new Date() } });
  }
  return settleProject(v.projectId);
}

async function settleProject(projectId: string) {
  const vs = await prisma.videoVariant.findMany({ where: { projectId } });
  if (vs.some((x) => ["queued", "rendering", "quality_check"].includes(x.status))) return { pending: true };
  const ok = vs.filter((x) => x.status === "awaiting_approval").length;
  const p = await prisma.videoProject.update({ where: { id: projectId }, data: { status: ok ? "ready" : "failed", finishedAt: new Date(), error: ok ? null : "No variant could be rendered." } });
  await notify({ brandId: p.brandId, level: ok ? "info" : "warning", title: ok ? `${ok} video${ok === 1 ? "" : "s"} waiting for your approval` : "Video project failed", body: ok ? "Preview them in the Approval Centre." : (vs[0]?.error ?? undefined), link: "/approvals" });
  return { ready: ok };
}

// ---------------------------------------------------------------------------------------------
// Approval Centre
// ---------------------------------------------------------------------------------------------

export async function listProjects(userId: string, brandId: string) {
  await ownedBrand(userId, brandId);
  return prisma.videoProject.findMany({ where: { brandId }, orderBy: { createdAt: "desc" }, take: 20, include: { variants: { orderBy: { index: "asc" } } } });
}

async function ownedVariant(userId: string, variantId: string) {
  const v = await prisma.videoVariant.findFirst({ where: { id: variantId, brand: { ownerId: userId, archivedAt: null } }, include: { project: true } });
  if (!v) throw new AppError("Video not found.", 404, "not_found");
  return v;
}

export const approveSchema = z.object({
  accountIds: z.array(z.string()).min(1).max(10),
  scheduledAt: z.string().datetime(),
  timezone: z.string().max(64).default("Europe/Rome"),
  captionInstagram: z.string().max(2200).optional(),
  captionTiktok: z.string().max(2200).optional(),
  tiktokPrivacy: z.enum(["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"]).default("PUBLIC_TO_EVERYONE"),
});

/** Approves one variant and schedules one post per chosen account. Publishing is done later by the queue. */
export async function approveVariant(userId: string, variantId: string, input: z.infer<typeof approveSchema>): Promise<VideoVariant> {
  const v = await ownedVariant(userId, variantId);
  if (v.status !== "awaiting_approval") throw new AppError(v.status === "scheduled" ? "This video is already scheduled." : "Only a video waiting for approval can be approved.", 409, "studio_not_awaiting");
  if (!v.mediaId) throw new AppError("This video has no file.", 409, "studio_no_media");
  const accounts = await prisma.socialAccount.findMany({ where: { id: { in: input.accountIds }, brandId: v.brandId, status: { not: "disconnected" } } });
  if (accounts.length !== new Set(input.accountIds).size) throw new AppError("Pick accounts of this workspace.", 400, "studio_bad_accounts");
  const when = new Date(input.scheduledAt);
  if (when.getTime() < Date.now() + 60_000) throw new AppError("Pick a time at least a minute from now.", 400, "past_time");
  // Mark first, so a second click cannot schedule the same video twice.
  const claimed = await prisma.videoVariant.updateMany({ where: { id: v.id, status: "awaiting_approval" }, data: { status: "approved", decidedAt: new Date() } });
  if (!claimed.count) throw new AppError("This video was already decided.", 409, "studio_not_awaiting");
  const captions = v.captions as { instagram?: string; tiktok?: string };
  const tags = v.hashtags.join(" ");
  const postIds: string[] = [];
  try {
    for (const a of accounts) {
      const base = a.provider === "tiktok" ? (input.captionTiktok ?? captions.tiktok ?? "") : (input.captionInstagram ?? captions.instagram ?? "");
      const body = [base.trim(), tags].filter(Boolean).join("\n\n").slice(0, 2200);
      const overrides: Record<string, unknown> = a.provider === "tiktok" ? { tiktok: { privacyLevel: input.tiktokPrivacy } } : {};
      const post = await createPost(userId, v.brandId, { title: v.hook.slice(0, 100), body, tags: v.hashtags.map((h) => h.replace(/^#/, "")).slice(0, 20), campaignTag: `studio:${v.projectId}`, mediaIds: [v.mediaId], targets: [{ socialAccountId: a.id, overrides }], scheduledAt: when.toISOString(), scheduleTimezone: input.timezone });
      postIds.push(post.id);
      await schedulePost(userId, post.id, { scheduledAt: when, scheduleTimezone: input.timezone });
    }
  } catch (err) {
    // Leave it reviewable; posts already made stay as drafts/scheduled and are listed in the error.
    await prisma.videoVariant.update({ where: { id: v.id }, data: { status: postIds.length ? "scheduled" : "awaiting_approval", postIds, error: `Scheduling stopped: ${(err as Error).message}`.slice(0, 500) } });
    throw err;
  }
  await audit({ actorUserId: userId, brandId: v.brandId, action: "studio.approved", targetType: "video_variant", targetId: v.id, details: { posts: postIds, at: when.toISOString() } });
  return prisma.videoVariant.update({ where: { id: v.id }, data: { status: "scheduled", postIds, scheduledFor: when, error: null } });
}

export async function rejectVariant(userId: string, variantId: string): Promise<VideoVariant> {
  const v = await ownedVariant(userId, variantId);
  if (!["awaiting_approval", "failed"].includes(v.status)) throw new AppError("Only a video waiting for approval can be rejected.", 409, "studio_not_awaiting");
  await audit({ actorUserId: userId, brandId: v.brandId, action: "studio.rejected", targetType: "video_variant", targetId: v.id });
  return prisma.videoVariant.update({ where: { id: v.id }, data: { status: "rejected", decidedAt: new Date() } });
}

/** Renders the same variant again (free). */
export async function rerenderVariant(userId: string, variantId: string): Promise<VideoVariant> {
  const v = await ownedVariant(userId, variantId);
  if (!["awaiting_approval", "failed", "rejected"].includes(v.status)) throw new AppError("This video cannot be rendered again now.", 409, "studio_busy");
  const u = await prisma.videoVariant.update({ where: { id: v.id }, data: { status: "queued", error: null, theme: (v.theme + 1) % 3 } });
  await prisma.videoProject.update({ where: { id: v.projectId }, data: { status: "rendering", finishedAt: null } });
  await enqueue("studio_render", { variantId: v.id }, { dedupeKey: `studio_render:${v.id}:${Date.now()}`, brandId: v.brandId, maxAttempts: 2 });
  return u;
}
