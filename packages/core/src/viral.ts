/**
 * Viral Intelligence: references (links and files), official discovery, and original versions.
 *
 * Rules this file keeps:
 *  - Only official, documented access. TikTok's research tools are closed to commercial use, and
 *    Instagram/Facebook have no general search for other people's videos; those stay "add a link".
 *  - YouTube's developer policies forbid derived metrics and stored copies. Its figures are shown
 *    exactly as returned, in YouTube's own order, and are removed after 30 days. No score is
 *    computed from them and no video is downloaded.
 *  - A score exists only for figures the owner typed in or owns, and only when there is enough data.
 *  - A video is analysed only from a file the owner says is theirs or licensed.
 *  - A new version reuses structure (lengths, pace), never words, voice, pictures or music.
 */
import { z } from "zod";
import { prisma, type Prisma, type VideoReference } from "@sm/db";
import { http } from "@sm/integrations";
import { AppError } from "./connections";
import { audit } from "./audit";
import { getSecretSetting, setSecretSetting } from "./settings";
import { enqueueCreative } from "./creative";

const J = (v: unknown) => v as Prisma.InputJsonValue;
const KEY = "viral.youtubeKey";
const YT = "https://www.googleapis.com/youtube/v3";
const STALE_MS = 30 * 86_400_000;

export const DISCOVERY = [
  { platform: "youtube", label: "YouTube and Shorts", state: "needs_key", detail: "Official YouTube Data API. Needs a free Google API key." },
  { platform: "tiktok", label: "TikTok", state: "planned", detail: "Not built yet. TikTok has an official trending list for business accounts (popular hashtags and their top videos, without view counts). It needs a TikTok for Business app that TikTok approves. Until then, add a link or your own file." },
  { platform: "instagram", label: "Instagram Reels", state: "planned", detail: "Not built yet. Instagram officially offers top posts for a hashtag (likes and comments, no view counts) and the public figures of business accounts you name. Both need a Meta app that Meta has reviewed. Until then, add a link or your own file." },
  { platform: "facebook", label: "Facebook Reels", state: "unsupported", detail: "No official search for other pages' Reels was found. Add a link or your own file." },
] as const;

export async function getYoutubeKey(): Promise<string | null> { return (await getSecretSetting(KEY)) ?? (await getSecretSetting("youtube.apiKey")) ?? process.env.YOUTUBE_API_KEY ?? null; }
export async function saveYoutubeKey(userId: string, key: string) {
  if (key) {
    const r = await http<{ error?: { message?: string } }>(`${YT}/videoCategories?part=snippet&regionCode=IT`, { headers: { "x-goog-api-key": key }, timeoutMs: 15_000 });
    if (r.status !== 200) throw new AppError(`YouTube did not accept the key${r.data?.error?.message ? `: ${r.data.error.message}` : "."}`, 400, "youtube_key_refused");
  }
  await setSecretSetting(KEY, key || null);
  await setSecretSetting("youtube.apiKey", null); // the older place of the same key
  await audit({ actorUserId: userId, action: key ? "viral.youtube_key_saved" : "viral.youtube_key_removed" });
}

async function brandOf(userId: string, brandId: string) {
  const b = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId, archivedAt: null } });
  if (!b) throw new AppError("Workspace not found.", 404, "not_found");
  return b;
}
async function refOf(userId: string, id: string) {
  const r = await prisma.videoReference.findFirst({ where: { id, brand: { ownerId: userId, archivedAt: null } } });
  if (!r) throw new AppError("Reference not found.", 404, "not_found");
  return r;
}

// ---------------------------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------------------------

/** Platform and a tidy address from a pasted link. Only the platforms' own hosts are accepted. */
export function parseVideoUrl(raw: string): { platform: string; url: string; externalId: string | null } {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new AppError("That is not a web address.", 400, "bad_url"); }
  const h = u.hostname.replace(/^(www|m|vm|vt)\./, ""), p = u.pathname;
  const yt = h === "youtu.be" ? p.slice(1) : h === "youtube.com" ? (p.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1] ?? u.searchParams.get("v")) : null;
  if (yt && /^[\w-]{6,20}$/.test(yt)) return { platform: "youtube", url: p.startsWith("/shorts/") ? `https://www.youtube.com/shorts/${yt}` : `https://www.youtube.com/watch?v=${yt}`, externalId: yt };
  if (h === "tiktok.com") return { platform: "tiktok", url: `https://${u.hostname}${p}`, externalId: p.match(/\/video\/(\d+)/)?.[1] ?? null };
  const ig = h === "instagram.com" ? p.match(/^\/(?:[\w.]+\/)?(?:reel|reels|p)\/([\w-]+)/)?.[1] : null;
  if (ig) return { platform: "instagram", url: `https://www.instagram.com/reel/${ig}/`, externalId: ig };
  if (h === "facebook.com" || h === "fb.watch") return { platform: "facebook", url: `https://${u.hostname}${p}${u.searchParams.get("v") ? `?v=${u.searchParams.get("v")}` : ""}`, externalId: p.match(/\/(?:reel|videos)\/(\d+)/)?.[1] ?? null };
  if (/(^|\.)linkedin\.com$/.test(h) && /^\/(posts|feed\/update|pulse|video)\//.test(p)) return { platform: "linkedin", url: `https://www.linkedin.com${p}`, externalId: p.match(/(?:activity|share|ugcPost)[:-](\d{10,25})/)?.[1] ?? null };
  if (/(^|\.)reddit\.com$/.test(h) && /^\/r\/\w+\/comments\//.test(p)) return { platform: "reddit", url: `https://www.reddit.com${p}`, externalId: p.match(/\/comments\/(\w+)/)?.[1] ?? null };
  throw new AppError("Paste a link to a post or video on YouTube, TikTok, Instagram, Facebook, LinkedIn or Reddit.", 400, "bad_url");
}

/** Title and author from the platform's public embed endpoint (documented, no key). Best effort. */
async function embedDetails(platform: string, url: string): Promise<{ title?: string; author?: string }> {
  const at = platform === "youtube" ? "https://www.youtube.com/oembed?format=json&url=" : platform === "tiktok" ? "https://www.tiktok.com/oembed?url=" : null;
  if (!at) return {};
  try {
    const r = await http<{ title?: string; author_name?: string }>(at + encodeURIComponent(url), { timeoutMs: 8_000 });
    return r.status === 200 ? { title: r.data?.title?.slice(0, 300), author: r.data?.author_name?.slice(0, 120) } : {};
  } catch { return {}; }
}

const count = z.number().int().nonnegative().max(1e12).optional();
export const metricsSchema = z.object({ views: count, likes: count, comments: count, shares: count, followers: count, publishedAt: z.string().datetime().optional() });
export type Metrics = z.infer<typeof metricsSchema>;
export const addReferenceSchema = z.object({
  brandId: z.string().min(1),
  url: z.string().max(1000).optional(),
  title: z.string().trim().max(300).optional(),
  mediaId: z.string().optional(),
  rights: z.enum(["reference_only", "owned", "licensed"]).default("reference_only"),
  metrics: metricsSchema.optional(),
  author: z.string().trim().max(120).optional(),
}).refine((x) => x.url || x.mediaId, { message: "Paste a link or add a file." })
  .refine((x) => !x.mediaId || x.rights !== "reference_only", { message: "Confirm that the file is yours or licensed to you." });

/** LinkedIn gives a program nothing about a post, but its address holds the author's name in the network and the post's first words. Shown as taken from the address. */
export function linkedinWords(url: string): { title: string; author: string } | null {
  const m = /linkedin\.com\/posts\/([^/_]+)_(.+?)-(?:activity|share|ugcPost)-\d+/.exec(url); if (!m) return null;
  let words = m[2]!; try { words = decodeURIComponent(words); } catch { /* kept as it is */ }
  return { title: `${words.replace(/-/g, " ").trim().slice(0, 200)} … (from the address)`, author: m[1]!.slice(0, 100) };
}
export async function addReference(userId: string, input: z.infer<typeof addReferenceSchema> & { /** Who gave the figures, when it was not the owner. Set by the server only. */ figuresFrom?: string }): Promise<VideoReference> {
  const b = await brandOf(userId, input.brandId);
  if (input.mediaId) {
    const m = await prisma.mediaAsset.findFirst({ where: { id: input.mediaId, brandId: b.id, status: "ready" } });
    if (!m || !m.mimeType.startsWith("video/")) throw new AppError("Add a finished video upload of this workspace.", 400, "bad_media");
  }
  const link = input.url ? parseVideoUrl(input.url) : null;
  const d = link && !input.title ? await embedDetails(link.platform, link.url) : {};
  const own = input.metrics && Object.values(input.metrics).some((x) => x !== undefined) ? { metrics: J(input.metrics), metricsSource: input.figuresFrom ?? "entered by you", metricsAt: new Date() } : {};
  const named = link && !input.title && !d.title ? linkedinWords(link.url) : null;
  const data = { title: input.title || d.title || named?.title || "", author: input.author ?? d.author ?? named?.author ?? null, rights: input.rights, mediaId: input.mediaId ?? null, ...own };
  const old = link ? await prisma.videoReference.findUnique({ where: { brandId_url: { brandId: b.id, url: link.url } } }) : null;
  // The same link again adds what is new and keeps the analysis already made.
  const r = old
    ? await prisma.videoReference.update({ where: { id: old.id }, data: { ...own, ...(data.title && (input.title || d.title || !old.title) ? { title: data.title } : {}), ...(data.author && !old.author ? { author: data.author } : {}), ...(input.mediaId ? { mediaId: input.mediaId, rights: input.rights } : {}) } })
    : await prisma.videoReference.create({ data: { brandId: b.id, createdById: userId, platform: link?.platform ?? "upload", url: link?.url ?? null, externalId: link?.externalId ?? null, ...data } });
  await audit({ actorUserId: userId, brandId: b.id, action: "viral.reference_added", targetType: "video_reference", targetId: r.id, details: { platform: r.platform, rights: r.rights } });
  return r;
}

// ---------------------------------------------------------------------------------------------
// Score (owner's own figures only)
// ---------------------------------------------------------------------------------------------

export const DEFAULT_WEIGHTS = { velocity: 0.35, engagement: 0.35, reach: 0.2, freshness: 0.1 };
export interface Score { value: number | null; parts: Record<string, number | null>; confidence: "none" | "low" | "medium"; why: string }
/** 0–100 from known figures; unknown parts are left out and lower the confidence. */
export function scoreOf(m: Metrics | null, source: string | null, now = Date.now(), w = DEFAULT_WEIGHTS): Score {
  const none = (why: string): Score => ({ value: null, parts: {}, confidence: "none", why });
  if (source?.startsWith("reported by")) return none("These figures were reported by an assistant and were not checked.");
  if (source === "YouTube Data API") return none("YouTube does not allow scores built from its figures.");
  if (!m || m.views === undefined) return none("Add the view count to get a score.");
  if (m.views < 100) return none("Too few views to judge.");
  const days = m.publishedAt ? Math.max(0.25, (now - Date.parse(m.publishedAt)) / 86_400_000) : null;
  const cap = (x: number) => Math.max(0, Math.min(100, x));
  const acts = [m.likes, m.comments, m.shares].filter((x): x is number => x !== undefined);
  const parts: Record<string, number | null> = {
    velocity: days ? cap((Math.log10(m.views / days + 1) / 6) * 100) : null,
    engagement: acts.length ? cap((acts.reduce((a, b) => a + b, 0) / m.views) * 1000) : null,
    reach: m.followers ? cap((Math.log10(m.views / m.followers + 1) / Math.log10(11)) * 100) : null,
    freshness: days ? cap(100 - (days / 90) * 100) : null,
  };
  const known = Object.entries(parts).filter(([, v]) => v !== null) as Array<[keyof typeof w, number]>;
  if (!known.length) return none("Add likes, comments or the date to get a score.");
  const tot = known.reduce((a, [k]) => a + w[k], 0);
  return { value: Math.round(known.reduce((a, [k, v]) => a + v * w[k], 0) / tot), parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v === null ? null : Math.round(v)])), confidence: known.length >= 3 && m.views >= 1000 ? "medium" : "low", why: `Weighted from ${known.map(([k]) => k).join(", ")}; figures you entered.` };
}

// ---------------------------------------------------------------------------------------------
// YouTube discovery (official API)
// ---------------------------------------------------------------------------------------------

export const PERIODS = { "24h": 1, "7d": 7, "30d": 30, "90d": 90, all: null } as const;
export const discoverSchema = z.object({ brandId: z.string().min(1), query: z.string().trim().min(2).max(120), region: z.string().regex(/^[A-Z]{2}$/).default("IT"), language: z.string().regex(/^[a-z]{2}$/).optional(), period: z.enum(["24h", "7d", "30d", "90d", "all"]).default("7d"), length: z.enum(["short", "medium", "long", "any"]).default("short"), /** Keep only videos with at least this many views, where YouTube gives the count. */ minViews: z.number().int().min(0).max(1_000_000_000).optional(), limit: z.number().int().min(1).max(25).default(20) });
export interface FoundVideo { externalId: string; url: string; title: string; author: string; publishedAt: string; seconds: number | null; views: number | null; likes: number | null; comments: number | null }

const isoSeconds = (d?: string) => { const m = d?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return m ? +(m[1] ?? 0) * 86400 + +(m[2] ?? 0) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) : null; };

/** Ordered by views, YouTube also returns popular videos that have nothing to do with the subject. A video stays when its title, description, tags or channel name a word of the search. */
export function aboutSubject(query: string, v: { title: string; channelTitle: string; description?: string; tags?: string[] }): boolean {
  const flat = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, ""), all = flat([v.title, v.channelTitle, v.description ?? "", ...(v.tags ?? [])].join(" ")), ws = flat(query).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
  return !ws.length || ws.filter((w) => all.includes(w.length > 4 ? w.replace(/(s|es)$/, "") : w)).length >= Math.ceil(ws.length / 2);
}
/** One search (100 quota units of the free daily 10,000) plus one details call. Kept in YouTube's order. */
export async function discoverYoutube(userId: string, input: z.infer<typeof discoverSchema>): Promise<{ videos: FoundVideo[]; source: string; at: string }> {
  await brandOf(userId, input.brandId);
  const key = await getYoutubeKey();
  if (!key) throw new AppError("Add a free YouTube API key first.", 412, "youtube_key_missing");
  const days = PERIODS[input.period], headers = { "x-goog-api-key": key };
  const q = new URLSearchParams({ part: "snippet", type: "video", order: "viewCount", maxResults: String(input.limit), q: input.query, regionCode: input.region, safeSearch: "moderate", ...(input.language ? { relevanceLanguage: input.language } : {}), ...(input.length !== "any" ? { videoDuration: input.length } : {}), ...(days ? { publishedAfter: new Date(Date.now() - days * 86_400_000).toISOString().replace(/\.\d+Z$/, "Z") } : {}) });
  type E = { error?: { message?: string; errors?: Array<{ reason?: string }> } };
  const fail = (status: number, d: E) => new AppError(d?.error?.errors?.[0]?.reason === "quotaExceeded" ? "Today's free YouTube quota is used up. It resets at midnight Pacific time." : `YouTube: ${d?.error?.message ?? `error ${status}`}`, status === 403 ? 429 : 502, "youtube_error");
  const s = await http<{ items?: Array<{ id: { videoId?: string } }> } & E>(`${YT}/search?${q}`, { headers, timeoutMs: 20_000 });
  if (s.status !== 200) throw fail(s.status, s.data);
  const ids = (s.data.items ?? []).map((i) => i.id.videoId).filter((x): x is string => Boolean(x));
  if (!ids.length) return { videos: [], source: "YouTube Data API", at: new Date().toISOString() };
  const v = await http<{ items?: Array<{ id: string; snippet: { title: string; channelTitle: string; publishedAt: string; description?: string; tags?: string[] }; contentDetails?: { duration?: string }; statistics?: { viewCount?: string; likeCount?: string; commentCount?: string } }> } & E>(`${YT}/videos?part=snippet,contentDetails,statistics&id=${ids.join(",")}`, { headers, timeoutMs: 20_000 });
  if (v.status !== 200) throw fail(v.status, v.data);
  const by = new Map((v.data.items ?? []).map((i) => [i.id, i])), n = (x?: string) => (x === undefined ? null : Number(x));
  const videos = ids.map((id) => by.get(id)).filter((i) => i !== undefined).filter((i) => aboutSubject(input.query, i.snippet)).map((i) => ({ externalId: i.id, url: `https://www.youtube.com/watch?v=${i.id}`, title: i.snippet.title, author: i.snippet.channelTitle, publishedAt: i.snippet.publishedAt, seconds: isoSeconds(i.contentDetails?.duration), views: n(i.statistics?.viewCount), likes: n(i.statistics?.likeCount), comments: n(i.statistics?.commentCount) }));
  return { videos: input.minViews ? videos.filter((x) => x.views !== null && x.views >= input.minViews!) : videos, source: "YouTube Data API", at: new Date().toISOString() };
}

/** A video's length in seconds, from the official API. null without a key or when YouTube does not show it. */
export async function youtubeSeconds(externalId: string): Promise<number | null> {
  const key = await getYoutubeKey(); if (!key || !/^[\w-]{6,20}$/.test(externalId)) return null;
  const r = await http<{ items?: Array<{ contentDetails?: { duration?: string } }> }>(`${YT}/videos?part=contentDetails&id=${externalId}`, { headers: { "x-goog-api-key": key }, timeoutMs: 15_000 });
  return r.status === 200 ? isoSeconds(r.data.items?.[0]?.contentDetails?.duration) : null;
}

/** Saves one found video. The figures are read again from YouTube, never taken from the browser. */
export async function saveFoundVideo(userId: string, brandId: string, externalId: string): Promise<VideoReference> {
  const b = await brandOf(userId, brandId);
  const key = await getYoutubeKey();
  if (!key) throw new AppError("Add a free YouTube API key first.", 412, "youtube_key_missing");
  if (!/^[\w-]{6,20}$/.test(externalId)) throw new AppError("Video not found.", 404, "not_found");
  const r = await http<{ items?: Array<{ snippet: { title: string; channelTitle: string; publishedAt: string }; statistics?: Record<string, string>; contentDetails?: { duration?: string } }> }>(`${YT}/videos?part=snippet,statistics,contentDetails&id=${externalId}`, { headers: { "x-goog-api-key": key }, timeoutMs: 15_000 });
  const i = r.status === 200 ? r.data.items?.[0] : null;
  if (!i) throw new AppError("YouTube no longer shows this video.", 404, "not_found");
  const n = (k: string) => (i.statistics?.[k] === undefined ? undefined : Number(i.statistics[k]));
  const url = `https://www.youtube.com/watch?v=${externalId}`;
  const data = { title: i.snippet.title.slice(0, 300), author: i.snippet.channelTitle, metrics: J({ views: n("viewCount"), likes: n("likeCount"), comments: n("commentCount"), publishedAt: i.snippet.publishedAt, seconds: isoSeconds(i.contentDetails?.duration) ?? undefined }), metricsSource: "YouTube Data API", metricsAt: new Date(), inspiration: true };
  return prisma.videoReference.upsert({ where: { brandId_url: { brandId: b.id, url } }, create: { brandId: b.id, createdById: userId, platform: "youtube", url, externalId, ...data }, update: data });
}

/** YouTube figures older than 30 days are removed (its storage rule). Runs in the hourly housekeeping. */
export async function purgeStaleYoutubeFigures(): Promise<number> {
  const r = await prisma.$executeRaw`UPDATE "VideoReference" SET metrics = NULL, "metricsSource" = NULL, "metricsAt" = NULL WHERE "metricsSource" = 'YouTube Data API' AND "metricsAt" < ${new Date(Date.now() - STALE_MS)}`;
  return r;
}

// ---------------------------------------------------------------------------------------------
// Reference actions
// ---------------------------------------------------------------------------------------------

export async function listReferences(userId: string, brandId: string) {
  await brandOf(userId, brandId);
  const rs = await prisma.videoReference.findMany({ where: { brandId }, orderBy: { createdAt: "desc" }, take: 100 });
  return rs.map((r) => ({ ...r, score: scoreOf(r.metrics as Metrics | null, r.metricsSource) }));
}

export async function analyseReference(userId: string, id: string) {
  const r = await refOf(userId, id);
  if (!r.mediaId || r.rights === "reference_only") throw new AppError("To analyse the video itself, add a file you own or have a licence for. Links are saved with their public details only.", 409, "viral_no_file");
  const c = await prisma.videoReference.updateMany({ where: { id, status: { notIn: ["queued", "analysing"] } }, data: { status: "queued", error: null } });
  if (!c.count) throw new AppError("This video is already being analysed.", 409, "viral_busy");
  return enqueueCreative({ ownerId: userId, brandId: r.brandId, kind: "analyse", payload: {}, referenceId: id });
}

export async function setInspiration(userId: string, id: string, on: boolean) { await refOf(userId, id); return prisma.videoReference.update({ where: { id }, data: { inspiration: on } }); }
export async function deleteReference(userId: string, id: string) {
  const r = await refOf(userId, id);
  await prisma.creativeJob.updateMany({ where: { referenceId: id, status: { in: ["queued", "running"] } }, data: { status: "cancelled", finishedAt: new Date() } });
  await prisma.videoReference.delete({ where: { id } });
  await audit({ actorUserId: userId, brandId: r.brandId, action: "viral.reference_deleted", targetType: "video_reference", targetId: id });
}

const structureSchema = z.object({ seconds: z.number(), shots: z.number(), hookSeconds: z.number().nullable().catch(null), wordsPerMinute: z.number().nullable().catch(null), tempoBpm: z.number().nullable().catch(null), hookIsQuestion: z.boolean().catch(false), narrated: z.boolean().catch(false) });
/**
 * What a new version may take from a reference: numbers about its structure. The reference's words,
 * title and pictures are not passed on, so the AI cannot copy them.
 */
export async function structureBrief(userId: string, id: string): Promise<{ brandId: string; text: string; seconds: number }> {
  const r = await refOf(userId, id);
  const s = structureSchema.safeParse((r.analysis as { structure?: unknown } | null)?.structure);
  if (!s.success) throw new AppError("Analyse this video first.", 409, "viral_not_analysed");
  const x = s.data;
  return { brandId: r.brandId, seconds: Math.max(15, Math.min(60, Math.round(x.seconds))), text: `Follow this measured structure, with entirely original words, idea and pictures: about ${Math.round(x.seconds)} s, ${x.shots} shots, opening of about ${x.hookSeconds ?? 3} s${x.hookIsQuestion ? " that asks a question" : ""}${x.narrated ? `, narrated${x.wordsPerMinute ? ` at about ${x.wordsPerMinute} words a minute` : ""}` : ", little or no speech"}${x.tempoBpm ? `, music near ${x.tempoBpm} BPM` : ""}.` };
}
