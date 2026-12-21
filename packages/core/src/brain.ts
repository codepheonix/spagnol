/**
 * Content brain. Once a week (or when the owner presses "Research now") it:
 *   1. collects what is working: web search through the owner's AI key, the most-viewed recent
 *      YouTube videos in the niche (official API, optional key), and this workspace's own best posts;
 *   2. asks the model for the patterns behind them and for original post ideas in that style;
 *   3. stores the sources, the patterns and the ideas, and tells the owner they are waiting.
 * Nothing is published here. An idea becomes a post only when the owner approves it
 * (`decideIdea`); TikTok ideas go into the day-and-time folders for manual posting.
 *
 * Limits: the model reads titles, descriptions, thumbnails' text and public pages. It does not
 * watch videos and it does not browse Instagram, TikTok or LinkedIn feeds.
 */
import { z } from "zod";
import { prisma, type Brand, type ContentIdea, type Prisma } from "@sm/db";
import { http } from "@sm/integrations";
import { getAiConfig, getSecretSetting } from "./settings";
import { research, type ResearchSource } from "./ai-providers";
import { AppError } from "./connections";
import { enqueue, PermanentJobError } from "./queue";
import { audit, notify } from "./audit";
import { localToUtc, zoneOffsetMinutes } from "./schedule";
import { createPost, schedulePost } from "./posts";

export const BRAIN_PLATFORMS = ["linkedin", "instagram", "tiktok"] as const;
export type BrainPlatform = (typeof BRAIN_PLATFORMS)[number];

export const brainSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  /** In the owner's words: what the account is about and who it is for. */
  niche: z.string().max(600).default(""),
  /** Search words, e.g. "AI tools for small business". */
  keywords: z.array(z.string().min(1).max(80)).max(10).default([]),
  platforms: z.array(z.enum(BRAIN_PLATFORMS)).min(1).default(["linkedin", "instagram", "tiktok"]),
  ideasPerRun: z.number().int().min(1).max(14).default(5),
  language: z.enum(["en", "it"]).default("en"),
  /** Most web searches one run may make (each costs the provider's search fee). */
  maxSearches: z.number().int().min(0).max(20).default(8),
});
export type BrainSettings = z.infer<typeof brainSettingsSchema>;

export function brainSettings(brand: Pick<Brand, "settings">): BrainSettings {
  const raw = ((brand.settings ?? {}) as Record<string, unknown>).brain ?? {};
  const parsed = brainSettingsSchema.safeParse(raw);
  return parsed.success ? parsed.data : brainSettingsSchema.parse({});
}

async function ownedBrand(userId: string, brandId: string) {
  const brand = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId } });
  if (!brand) throw new AppError("Workspace not found.", 404, "not_found");
  return brand;
}

export async function saveBrainSettings(userId: string, brandId: string, input: unknown): Promise<BrainSettings> {
  const brand = await ownedBrand(userId, brandId);
  const next = brainSettingsSchema.parse(input);
  const settings = { ...((brand.settings ?? {}) as Record<string, unknown>), brain: next };
  await prisma.brand.update({ where: { id: brandId }, data: { settings: settings as Prisma.InputJsonValue } });
  await audit({ actorUserId: userId, brandId, action: "brain.settings", details: { enabled: next.enabled, platforms: next.platforms, ideasPerRun: next.ideasPerRun } });
  return next;
}

// ---------------------------------------------------------------------------------------------
// Starting a run
// ---------------------------------------------------------------------------------------------

export async function startResearch(userId: string | null, brandId: string, trigger: "manual" | "schedule") {
  const brand = userId ? await ownedBrand(userId, brandId) : await prisma.brand.findUniqueOrThrow({ where: { id: brandId } });
  const s = brainSettings(brand);
  if (!s.niche.trim() && !s.keywords.length && !brand.description && !brand.industry) throw new AppError("Describe the niche first (Brain → Settings).", 422, "brain_no_niche");
  if (!(await getAiConfig())?.model) throw new AppError("Add an AI key and choose a model in Settings first.", 412, "ai_not_configured");
  const running = await prisma.researchRun.findFirst({ where: { brandId, status: { in: ["queued", "running"] }, createdAt: { gt: new Date(Date.now() - 30 * 60_000) } } });
  if (running) return running;
  const run = await prisma.researchRun.create({ data: { brandId, trigger, brief: { niche: s.niche, keywords: s.keywords, platforms: s.platforms, language: s.language } } });
  await enqueue("brain_research", { runId: run.id }, { dedupeKey: `brain_research:${run.id}`, brandId, maxAttempts: 2 });
  if (userId) await audit({ actorUserId: userId, brandId, action: "brain.research_start", targetType: "research_run", targetId: run.id });
  return run;
}

/** ISO week number, used so the weekly run happens once per week however often the scheduler ticks. */
export function isoWeekKey(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const week = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86_400_000 + 1) / 7);
  return `${y}-W${String(week).padStart(2, "0")}`;
}

/** Called by the periodic scheduler: one run per workspace per week, for workspaces that switched the brain on. */
export async function armWeeklyResearch(now = new Date()): Promise<number> {
  const brands = await prisma.brand.findMany({ where: { archivedAt: null } });
  let n = 0;
  for (const b of brands) {
    if (!brainSettings(b).enabled) continue;
    await enqueue("brain_weekly", { brandId: b.id }, { dedupeKey: `brain_weekly:${b.id}:${isoWeekKey(now)}`, brandId: b.id, once: true });
    n++;
  }
  return n;
}

export async function weeklyResearchJob(brandId: string) {
  const brand = await prisma.brand.findUnique({ where: { id: brandId } });
  if (!brand || brand.archivedAt || !brainSettings(brand).enabled) return { skipped: "brain off" };
  try {
    const run = await startResearch(null, brandId, "schedule");
    return { runId: run.id };
  } catch (err) {
    await notify({ brandId, level: "warning", title: "The weekly research did not start", body: (err as Error).message, link: "/brain" });
    return { skipped: (err as Error).message };
  }
}

// ---------------------------------------------------------------------------------------------
// Inputs: YouTube's most-viewed recent videos, and this workspace's own best posts
// ---------------------------------------------------------------------------------------------

export interface YoutubeFinding { title: string; url: string; channel: string; views: number | null; likes: number | null; comments: number | null; durationSeconds: number | null; publishedAt: string; description: string }

function isoDurationSeconds(d?: string): number | null {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d ?? "");
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : null;
}

/** Most-viewed videos of the last 30 days for the search words, through YouTube's official Data API. */
export async function youtubeMostViewed(apiKey: string, query: string, opts: { language?: string; max?: number; now?: Date } = {}): Promise<YoutubeFinding[]> {
  const since = new Date((opts.now ?? new Date()).getTime() - 30 * 86_400_000).toISOString();
  const q = new URLSearchParams({ part: "snippet", type: "video", order: "viewCount", maxResults: String(opts.max ?? 12), q: query, publishedAfter: since, key: apiKey, ...(opts.language ? { relevanceLanguage: opts.language } : {}) });
  const s = await http<{ items?: Array<{ id?: { videoId?: string } }>; error?: { message?: string } }>(`https://www.googleapis.com/youtube/v3/search?${q}`, { timeoutMs: 20_000 });
  if (s.status !== 200) throw new AppError(`YouTube search failed: ${s.data?.error?.message ?? s.status}`, 502, "youtube_error");
  const ids = (s.data.items ?? []).map((i) => i.id?.videoId).filter((x): x is string => Boolean(x));
  if (!ids.length) return [];
  const v = await http<{ items?: Array<{ id: string; snippet?: { title?: string; channelTitle?: string; publishedAt?: string; description?: string }; statistics?: { viewCount?: string; likeCount?: string; commentCount?: string }; contentDetails?: { duration?: string } }> }>(`https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({ part: "snippet,statistics,contentDetails", id: ids.join(","), key: apiKey })}`, { timeoutMs: 20_000 });
  if (v.status !== 200) throw new AppError(`YouTube details failed: ${v.status}`, 502, "youtube_error");
  const num = (x?: string) => (x === undefined ? null : Number(x));
  return (v.data.items ?? []).map((i) => ({ title: i.snippet?.title ?? "", url: `https://www.youtube.com/watch?v=${i.id}`, channel: i.snippet?.channelTitle ?? "", views: num(i.statistics?.viewCount), likes: num(i.statistics?.likeCount), comments: num(i.statistics?.commentCount), durationSeconds: isoDurationSeconds(i.contentDetails?.duration), publishedAt: i.snippet?.publishedAt ?? "", description: (i.snippet?.description ?? "").slice(0, 300) }));
}

/** This workspace's published posts with their best recorded numbers (absent numbers stay absent). */
async function ownBestPosts(brandId: string) {
  const targets = await prisma.postTarget.findMany({ where: { status: "published", post: { brandId }, remotePostId: { not: null } }, include: { post: true, socialAccount: true }, orderBy: { updatedAt: "desc" }, take: 60 });
  if (!targets.length) return [];
  const metrics = await prisma.analyticsMetric.findMany({ where: { brandId, scope: "post", subjectId: { in: targets.map((t) => t.remotePostId!) } } });
  return targets
    .map((t) => {
      const m = Object.fromEntries(metrics.filter((x) => x.subjectId === t.remotePostId && x.value !== null).map((x) => [x.metric, x.value]));
      return { platform: t.socialAccount.provider, text: t.post.body.slice(0, 280), postedAt: t.post.publishedAt?.toISOString() ?? null, metrics: m };
    })
    .filter((p) => Object.keys(p.metrics).length)
    .sort((a, b) => (Number(b.metrics.views ?? b.metrics.impressions ?? 0) - Number(a.metrics.views ?? a.metrics.impressions ?? 0)))
    .slice(0, 10);
}

// ---------------------------------------------------------------------------------------------
// The model's answer
// ---------------------------------------------------------------------------------------------

const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;

// The model's answer is read leniently: text that is too long is cut, a time like "6:30 PM" or
// "18.30" is normalised, a weekday name becomes its number, an idea without a title is dropped,
// and one bad idea never throws away the others. Only an answer with no usable JSON fails.
const text = (max: number) => z.preprocess((v) => (v == null ? undefined : (typeof v === "string" ? v : typeof v === "number" ? String(v) : JSON.stringify(v)).slice(0, max)), z.string().default(""));
const list = <T extends z.ZodTypeAny>(item: T, max: number) =>
  z.preprocess((v) => (v == null ? undefined : (Array.isArray(v) ? v : [v]).slice(0, max)), z.array(item).default([]));
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
function toWeekday(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return Math.min(7, Math.max(1, Math.round(v === 0 ? 7 : v)));
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n) && v.trim() !== "") return toWeekday(n);
    const i = DAYS.findIndex((d) => d.startsWith(v.trim().toLowerCase().slice(0, 3)));
    if (i >= 0) return i + 1;
  }
  return undefined;
}
function toTime(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const m = /^\s*(\d{1,2})(?:[:.h](\d{2}))?\s*(am|pm)?\s*$/i.exec(v);
  if (!m) return undefined;
  let h = Number(m[1]);
  const min = Number(m[2] ?? "0");
  const ap = m[3]?.toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h > 23 || min > 59) return undefined;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
const sceneSchema = z.preprocess((v) => (v && typeof v === "object" ? v : { visual: v }), z.object({
  seconds: z.preprocess((v) => { const n = Number(v); return Number.isFinite(n) ? Math.min(120, Math.max(0, n)) : undefined; }, z.number().default(3)),
  visual: text(500),
  onScreenText: text(300),
  voiceover: text(600),
}));
const timeSchema = z.preprocess(
  (v) => (v && typeof v === "object" ? { ...(v as object), weekday: toWeekday((v as { weekday?: unknown }).weekday), time: toTime((v as { time?: unknown }).time) } : v),
  z.object({ platform: text(40), weekday: z.number().int().min(1).max(7), time: z.string().regex(timeRe) }),
);
const ideaSchema = z.object({
  title: z.preprocess((v) => (typeof v === "string" ? v.trim().slice(0, 200) : v), z.string().min(1)),
  hook: text(400),
  script: text(4000),
  scenes: list(sceneSchema, 30),
  caption: text(2200),
  hashtags: list(text(60), 30),
  platforms: list(text(40), 10),
  // A bad time entry is dropped (the idea falls back to a default slot), not the whole idea.
  bestTimes: z.preprocess((v) => (Array.isArray(v) ? v.filter((t) => timeSchema.safeParse(t).success).slice(0, 21) : undefined), z.array(timeSchema).default([])),
  why: text(1500),
  inspiredBy: list(text(500), 10),
});
const patternsSchema = z.object({
  hooks: list(text(300), 15),
  structure: list(text(300), 15),
  length: text(300),
  captions: list(text(300), 15),
  hashtags: list(text(60), 30),
  postingTimes: list(text(200), 15),
  avoid: list(text(300), 15),
});
type Idea = z.infer<typeof ideaSchema>;
export type BrainOutput = { patterns: z.infer<typeof patternsSchema>; ideas: Idea[]; dropped: number };

/** Every balanced {...} block in the text, longest first (a JSON answer may be wrapped in prose). */
export function jsonBlocks(t: string): string[] {
  const out: string[] = [];
  for (let i = t.indexOf("{"); i >= 0 && out.length < 40; i = t.indexOf("{", i + 1)) {
    let depth = 0;
    let inStr = false;
    for (let j = i; j < t.length; j++) {
      const c = t[j];
      if (inStr) {
        if (c === "\\") j++;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        out.push(t.slice(i, j + 1));
        break;
      }
    }
  }
  return out.sort((a, b) => b.length - a.length);
}

/** Reads the model's JSON, tolerating code fences, prose around it and small format slips. Throws if no usable JSON is there. */
export function parseBrainOutput(answer: string): BrainOutput {
  const fences = [...answer.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]).reverse();
  const candidates = [...fences, answer, ...jsonBlocks(answer)].filter((x): x is string => Boolean(x && x.trim()));
  for (const c of candidates) {
    let data: unknown;
    try {
      data = JSON.parse(c);
    } catch {
      continue;
    }
    if (!data || typeof data !== "object" || !Array.isArray((data as { ideas?: unknown }).ideas)) continue;
    const raw = (data as { ideas: unknown[] }).ideas.slice(0, 14);
    const ideas = raw.map((i) => ideaSchema.safeParse(i)).filter((r) => r.success).map((r) => r.data as Idea);
    const patterns = patternsSchema.safeParse((data as { patterns?: unknown }).patterns ?? {});
    return { patterns: patterns.success ? patterns.data : patternsSchema.parse({}), ideas, dropped: raw.length - ideas.length };
  }
  throw new AppError("The model's answer was not in the expected format.", 502, "brain_bad_output");
}

/** The next occurrence of weekday (1 = Monday … 7 = Sunday) at HH:MM in the zone, after `from`. */
export function nextLocalSlot(weekday: number, time: string, timeZone: string, from: Date): Date {
  for (let i = 0; i < 15; i++) {
    const day = new Date(from.getTime() + i * 86_400_000);
    const local = new Date(day.getTime() + zoneOffsetMinutes(day, timeZone) * 60_000);
    const wd = local.getUTCDay() || 7;
    if (wd !== weekday) continue;
    const at = localToUtc(local.toISOString().slice(0, 10), time, timeZone);
    if (at.getTime() > from.getTime() + 30 * 60_000) return at;
  }
  return new Date(from.getTime() + 7 * 86_400_000);
}

function systemPrompt(brand: Brand, s: BrainSettings): string {
  const lang = s.language === "it" ? "Italian" : "English";
  return [
    `You are the content strategist for "${brand.name}". You study what is getting the most views right now in this niche and turn the patterns into ORIGINAL short-video and post ideas.`,
    `Niche, in the owner's words: ${s.niche || brand.description || brand.industry || "(not given)"}.`,
    brand.targetAudience ? `Audience: ${brand.targetAudience}.` : "",
    brand.brandVoice ? `Voice: ${brand.brandVoice}.` : "",
    `Platforms: ${s.platforms.join(", ")}. Write captions in ${lang}.`,
    "Rules: learn patterns (hooks, pacing, structure, length, caption style, hashtags, posting times); never copy anyone's script, footage, characters or catchphrases. Do not invent facts, numbers, prices or claims about the brand. Every video idea is an animated or motion-graphics short (9:16, 15–45 s) that ends on an end card with the brand's logo and name. Use only sources you actually found; if something is uncertain, say so in `why`.",
    "Answer with JSON only, no other text, in exactly this shape:",
    `{"patterns":{"hooks":[],"structure":[],"length":"","captions":[],"hashtags":[],"postingTimes":[],"avoid":[]},"ideas":[{"title":"","hook":"","script":"","scenes":[{"seconds":3,"visual":"","onScreenText":"","voiceover":""}],"caption":"","hashtags":["#tag"],"platforms":["linkedin","instagram","tiktok"],"bestTimes":[{"platform":"tiktok","weekday":1,"time":"18:00"}],"why":"","inspiredBy":["url"]}]}`,
    `weekday: 1 = Monday … 7 = Sunday; time: 24-hour HH:MM in ${brand.timezone}. Give one bestTimes entry per platform of the idea.`,
  ].filter(Boolean).join("\n");
}

// ---------------------------------------------------------------------------------------------
// The run itself (queue job)
// ---------------------------------------------------------------------------------------------

export async function researchJob(runId: string) {
  const run = await prisma.researchRun.findUnique({ where: { id: runId }, include: { brand: true } });
  if (!run) throw new PermanentJobError("Research run not found.");
  if (run.status === "done") return { already: true };
  const brand = run.brand;
  const s = brainSettings(brand);
  const cfg = await getAiConfig();
  if (!cfg?.model) {
    await prisma.researchRun.update({ where: { id: runId }, data: { status: "failed", error: "No AI key or model is set.", finishedAt: new Date() } });
    throw new PermanentJobError("No AI key or model is set.");
  }
  await prisma.researchRun.update({ where: { id: runId }, data: { status: "running", startedAt: new Date(), provider: cfg.provider, model: cfg.model, error: null } });
  const notes: string[] = [];
  let res: Awaited<ReturnType<typeof research>> | null = null;
  try {
    const query = (s.keywords.length ? s.keywords.join(" ") : s.niche || brand.industry || brand.name).slice(0, 200);
    let youtube: YoutubeFinding[] = [];
    const ytKey = (await getSecretSetting("youtube.apiKey")) ?? process.env.YOUTUBE_API_KEY ?? null;
    if (ytKey) youtube = await youtubeMostViewed(ytKey, query, { language: s.language }).catch((e: Error) => { notes.push(`YouTube: ${e.message}`); return []; });
    else notes.push("YouTube was not searched: no YouTube key in Settings.");
    const own = await ownBestPosts(brand.id);
    if (!own.length) notes.push("No published posts with results yet, so nothing was learned from this account's own history.");

    const user = [
      `Find what is getting the most views and engagement in this niche in the last 30 days, on ${s.platforms.join(", ")} and in general short-form video. Search words: ${query}.`,
      youtube.length ? `Most-viewed YouTube videos for these words in the last 30 days (official YouTube data):\n${JSON.stringify(youtube)}` : "",
      own.length ? `This account's own published posts and their numbers:\n${JSON.stringify(own)}` : "",
      `Then give ${s.ideasPerRun} original ideas for next week.`,
    ].filter(Boolean).join("\n\n");
    // Room for 5–14 full ideas with scenes; the provider adds room for thinking on top.
    res = await research(cfg, { system: systemPrompt(brand, s), user, maxSearches: s.maxSearches, maxTokens: 16_000 });
    if (!res.webSearchAvailable) notes.push(cfg.provider === "custom" ? "This AI server has no web search, so the web was not searched." : "Web search was switched off for this run.");
    if (res.stopReason === "max_tokens") notes.push("The answer reached the length limit and may be cut short.");
    const out = parseBrainOutput(res.text);
    if (out.dropped) notes.push(`${out.dropped} idea(s) in the answer were incomplete and were left out.`);
    if (!out.ideas.length) throw new AppError(res.stopReason === "max_tokens" ? "The answer was cut off before any complete idea. Try fewer ideas per run." : "The answer held no complete idea.", 502, "brain_no_ideas");

    const now = new Date();
    const sources = [
      ...res.sources.map((x: ResearchSource) => ({ ...x, kind: "web" })),
      ...youtube.map((y) => ({ title: y.title, url: y.url, kind: "youtube", metric: y.views === null ? null : `${y.views} views` })),
    ];
    const ideas = out.ideas.slice(0, s.ideasPerRun).map((i) => {
      const platforms = i.platforms.map((p) => p.toLowerCase()).filter((p): p is BrainPlatform => (s.platforms as string[]).includes(p));
      const plats = platforms.length ? platforms : s.platforms;
      const slots = plats.map((p) => {
        const t = i.bestTimes.find((b) => b.platform.toLowerCase() === p) ?? i.bestTimes[0] ?? { weekday: 2, time: "18:00" };
        return { platform: p, at: nextLocalSlot(t.weekday, t.time, brand.timezone, now).toISOString() };
      });
      const tags = [...new Set(i.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`).replace(/\s+/g, "")))].slice(0, 20);
      return { brandId: brand.id, runId, title: i.title, hook: i.hook, script: i.script, scenes: i.scenes as Prisma.InputJsonValue, caption: i.caption, hashtags: tags, platforms: plats, slots: slots as Prisma.InputJsonValue, reasoning: i.why, sourceUrls: i.inspiredBy.filter((u) => /^https?:\/\//.test(u)) };
    });
    await prisma.$transaction([
      prisma.researchRun.update({ where: { id: runId }, data: { status: "done", finishedAt: new Date(), findings: { ...out.patterns, notes } as Prisma.InputJsonValue, sources: sources as Prisma.InputJsonValue, webSearches: res.webSearches, inputTokens: res.inputTokens, outputTokens: res.outputTokens } }),
      prisma.contentIdea.createMany({ data: ideas }),
    ]);
    await notify({ brandId: brand.id, title: `${ideas.length} new ideas are waiting for your approval`, body: `Research used ${sources.length} sources.${notes.length ? ` ${notes.join(" ")}` : ""}`, link: "/brain" });
    return { ideas: ideas.length, sources: sources.length, webSearches: res.webSearches };
  } catch (err) {
    const message = (err as Error).message.slice(0, 500);
    // Keep what the model said and what it cost, so a failed run can be understood and is not free-looking.
    const usage = res ? { webSearches: res.webSearches, inputTokens: res.inputTokens, outputTokens: res.outputTokens } : {};
    const findings = { notes, ...(res ? { stopReason: res.stopReason ?? null, rawAnswer: res.text.slice(0, 20_000) } : {}) };
    await prisma.researchRun.update({ where: { id: runId }, data: { status: "failed", error: message, finishedAt: new Date(), findings: findings as Prisma.InputJsonValue, ...usage } });
    await notify({ brandId: brand.id, level: "warning", title: "Research failed", body: message, link: "/brain" });
    throw new PermanentJobError(message);
  }
}

// ---------------------------------------------------------------------------------------------
// Approval
// ---------------------------------------------------------------------------------------------

export const decisionSchema = z.object({
  action: z.enum(["approve", "reject"]),
  caption: z.string().max(2200).optional(),
  hashtags: z.array(z.string().max(60)).max(30).optional(),
  slots: z.array(z.object({ platform: z.enum(BRAIN_PLATFORMS), at: z.string().datetime() })).max(6).optional(),
  mediaId: z.string().max(40).nullable().optional(),
});

/** Platforms the app posts to by itself after approval. TikTok is posted by hand from its folders. */
const AUTO: BrainPlatform[] = ["linkedin", "instagram"];

export async function decideIdea(userId: string, ideaId: string, input: z.infer<typeof decisionSchema>): Promise<ContentIdea> {
  const idea = await prisma.contentIdea.findFirst({ where: { id: ideaId, brand: { ownerId: userId } } });
  if (!idea) throw new AppError("Idea not found.", 404, "not_found");
  if (!["proposed", "approved"].includes(idea.status)) throw new AppError("This idea was already decided.", 409, "already_decided");
  if (input.mediaId) {
    const m = await prisma.mediaAsset.findFirst({ where: { id: input.mediaId, brandId: idea.brandId } });
    if (!m) throw new AppError("That media file is not in this workspace.", 404, "not_found");
  }
  const edits = { caption: input.caption ?? idea.caption, hashtags: input.hashtags ?? idea.hashtags, slots: (input.slots ?? idea.slots) as Prisma.InputJsonValue, mediaId: input.mediaId === undefined ? idea.mediaId : input.mediaId };
  if (input.action === "reject") {
    const r = await prisma.contentIdea.update({ where: { id: ideaId }, data: { ...edits, status: "rejected", decidedAt: new Date() } });
    await audit({ actorUserId: userId, brandId: idea.brandId, action: "brain.reject", targetType: "content_idea", targetId: ideaId });
    return r;
  }

  const slots = (edits.slots as Array<{ platform: BrainPlatform; at: string }>) ?? [];
  const text = `${edits.caption}${edits.hashtags.length ? `\n\n${edits.hashtags.join(" ")}` : ""}`.trim();
  const notes: string[] = [];
  let postId: string | null = idea.postId;
  for (const slot of slots.filter((x) => AUTO.includes(x.platform))) {
    const accounts = await prisma.socialAccount.findMany({ where: { brandId: idea.brandId, provider: slot.platform, status: "connected" } });
    if (!accounts.length) {
      notes.push(`${slot.platform}: no connected account in this workspace, so nothing was scheduled.`);
      continue;
    }
    if (slot.platform === "instagram" && !edits.mediaId) {
      notes.push("instagram: waiting for the video — Instagram cannot post text alone.");
      continue;
    }
    const post = await createPost(userId, idea.brandId, { title: idea.title.slice(0, 200), body: text, tags: [], mediaIds: edits.mediaId ? [edits.mediaId] : [], targets: accounts.map((a) => ({ socialAccountId: a.id, overrides: {} })), campaignTag: `idea:${idea.id}` });
    postId ??= post.id;
    try {
      await schedulePost(userId, post.id, { scheduledAt: new Date(slot.at) });
    } catch (err) {
      notes.push(`${slot.platform}: saved as a draft post, not scheduled — ${(err as Error).message}`);
    }
  }
  const scheduled = postId ? await prisma.post.count({ where: { campaignTag: `idea:${idea.id}`, status: "scheduled" } }) : 0;
  const r = await prisma.contentIdea.update({ where: { id: ideaId }, data: { ...edits, status: scheduled ? "scheduled" : "approved", postId, decidedAt: new Date(), note: notes.join(" ") || null } });
  await audit({ actorUserId: userId, brandId: idea.brandId, action: "brain.approve", targetType: "content_idea", targetId: ideaId, details: { scheduled, notes } });
  return r;
}

// ---------------------------------------------------------------------------------------------
// TikTok folders: approved TikTok ideas by weekday and posting time, in the workspace's zone
// ---------------------------------------------------------------------------------------------

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export interface TikTokItem { ideaId: string; title: string; caption: string; hashtags: string[]; at: string; localDate: string; mediaId: string | null }
export interface TikTokFolder { day: (typeof WEEKDAYS)[number]; date: string; times: Array<{ time: string; items: TikTokItem[] }> }

/** Monday-to-Sunday of the week containing `weekOf`, each day split into its posting times. */
export async function tiktokFolders(userId: string, brandId: string, weekOf: Date): Promise<TikTokFolder[]> {
  const brand = await ownedBrand(userId, brandId);
  const tz = brand.timezone;
  const local = (d: Date) => new Date(d.getTime() + zoneOffsetMinutes(d, tz) * 60_000);
  const l = local(weekOf);
  const monday = new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate() - ((l.getUTCDay() || 7) - 1)));
  const days = WEEKDAYS.map((day, i) => ({ day, date: new Date(monday.getTime() + i * 86_400_000).toISOString().slice(0, 10) }));
  const ideas = await prisma.contentIdea.findMany({ where: { brandId, status: { in: ["approved", "scheduled", "posted"] }, platforms: { has: "tiktok" } }, orderBy: { createdAt: "asc" } });
  const items: Array<TikTokItem & { time: string }> = [];
  for (const i of ideas) {
    const slot = ((i.slots ?? []) as Array<{ platform: string; at: string }>).find((s) => s.platform === "tiktok");
    if (!slot) continue;
    const at = new Date(slot.at);
    const lt = local(at).toISOString();
    items.push({ ideaId: i.id, title: i.title, caption: i.caption, hashtags: i.hashtags, at: slot.at, localDate: lt.slice(0, 10), time: lt.slice(11, 16), mediaId: i.mediaId });
  }
  return days.map(({ day, date }) => {
    const mine = items.filter((x) => x.localDate === date);
    const times = [...new Set(mine.map((x) => x.time))].sort().map((time) => ({ time, items: mine.filter((x) => x.time === time).map(({ time: _t, ...rest }) => rest) }));
    return { day, date, times };
  });
}

/** The text a person pastes into TikTok: caption, a blank line, the hashtags. */
export function tiktokPostText(idea: Pick<ContentIdea, "caption" | "hashtags">): string {
  return `${idea.caption.trim()}${idea.hashtags.length ? `\n\n${idea.hashtags.join(" ")}` : ""}\n`;
}
