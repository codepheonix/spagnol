/**
 * One search over every network (Update 017-B). Each network is asked on its own and answers with its own results or
 * with the plain reason why it gave none. Results of one network are never shown for another.
 * What a network does not open to a program can still be found by a person or by the owner's assistant on the public web
 * and handed in as a link; its figures then carry the name of who reported them and count as unchecked.
 */
import { z } from "zod";
import { prisma } from "@sm/db";
import { AppError } from "./connections";
import { getSecretSetting } from "./settings";
import { addReference, discoverYoutube, getYoutubeKey, metricsSchema, PERIODS } from "./viral";
import { geminiSettings } from "./gemini";
import { searchTikTok, tiktokConnected } from "./tiktok-social";
import { readSource } from "./discovery";

export const NETWORKS = ["youtube", "tiktok", "instagram", "linkedin", "reddit"] as const;
export type Network = (typeof NETWORKS)[number];
export type Capability = "WORKING" | "REQUIRES CREDENTIALS" | "REQUIRES PLATFORM APPROVAL" | "NOT SUPPORTED" | "NOT IMPLEMENTED";
export interface Hit { platform: string; url: string; title: string; author: string | null; publishedAt: string | null; seconds: number | null; views: number | null; likes: number | null; comments: number | null; externalId: string | null; source: string; canWatch: boolean }
export interface NetworkAnswer { platform: Network; state: Capability; why: string | null; hits: Hit[]; words: Array<{ word: string; note: string | null; kind?: string }>; source: string | null; at: string }

export const searchSchema = z.object({
  brandId: z.string().min(1), query: z.string().trim().min(2).max(120), networks: z.array(z.enum(NETWORKS)).min(1).max(5).default([...NETWORKS]),
  region: z.string().regex(/^[A-Z]{2}$/).default("IT"), language: z.string().regex(/^[a-z]{2}$/).optional(), period: z.enum(["24h", "7d", "30d", "90d", "all"]).default("30d"),
  length: z.enum(["short", "medium", "long", "any"]).default("any"), minViews: z.number().int().min(0).max(1e10).optional(),
});
const IG_WHY = "Instagram shows a program other people's posts in two ways. Named professional accounts: needs your own Meta app and a Facebook Page linked to your Instagram, without a review. Hashtag search: Meta must also approve the app for \"Instagram Public Content Access\".";
const LI_WHY = "LinkedIn has no permitted way for a program to search other people's posts. Ask Claude or ChatGPT to look for them on the public web and save the links here, or paste a link yourself.";
export const COMPANY_PAGE_HOW = "BrightBean's hosted service offers only a personal LinkedIn profile: LinkedIn has not yet approved it for company pages (read on 27 December 2026). A company page is connected through Zernio, whose first two accounts are free: add its key in Settings, then connect LinkedIn in Social connections.";
const RD_WHY = "Reddit must approve each application, and commercial use needs an agreement with Reddit. Without it only pasted links are possible.";

/** What each network can do today, from what is really configured. */
export async function capabilityBoard(brandId: string): Promise<Array<{ area: string; what: string; state: Capability; why: string | null }>> {
  const [yt, gm, tt, ig, igw, rd, accounts] = await Promise.all([getYoutubeKey(), geminiSettings(), tiktokConnected(brandId), getSecretSetting("instagram.discovery"), getSecretSetting("instagram.discovery"), getSecretSetting("reddit.clientId"), prisma.socialAccount.findMany({ where: { brandId, status: "connected" }, select: { provider: true, accountType: true } })]);
  const has = (p: string, t?: string) => accounts.some((a) => a.provider === p && (!t || (a.accountType ?? "personal") === t)), pub = (p: string, name: string, t?: string) => ({ area: "Publishing", what: name, state: (has(p, t) ? "WORKING" : "REQUIRES CREDENTIALS") as Capability, why: has(p, t) ? null : "Connect this account in Social connections." });
  return [
    { area: "Trends", what: "YouTube search", state: yt ? "WORKING" : "REQUIRES CREDENTIALS", why: yt ? null : "A free YouTube Data API key." },
    { area: "Trends", what: "TikTok trends", state: tt ? "WORKING" : "REQUIRES CREDENTIALS", why: tt ? "What people search for and which hashtags fit your subject, and your own videos' figures." : "Sign in with TikTok once." },
    { area: "Trends", what: "TikTok: other people's videos by subject", state: "NOT SUPPORTED", why: "TikTok offers this only for popular music tracks, and to approved academic researchers. Your assistant can find such videos on the public web and hand in the links." },
    { area: "Trends", what: "Instagram: named creators", state: igw ? "WORKING" : "REQUIRES CREDENTIALS", why: igw ? null : IG_WHY },
    { area: "Trends", what: "Instagram: hashtag search", state: ig ? "WORKING" : "REQUIRES PLATFORM APPROVAL", why: ig ? null : IG_WHY },
    { area: "Trends", what: "LinkedIn search by the app itself", state: "NOT SUPPORTED", why: LI_WHY },
    { area: "Trends", what: "LinkedIn, Instagram and Reddit posts found by your assistant on the public web", state: "WORKING", why: "The assistant searches and hands in the links. Figures it reports are marked as unchecked." },
    { area: "Trends", what: "Reddit search", state: rd ? "WORKING" : "REQUIRES PLATFORM APPROVAL", why: rd ? null : RD_WHY },
    { area: "Understanding", what: "Watching a public YouTube video", state: gm ? "WORKING" : "REQUIRES CREDENTIALS", why: gm ? null : "Your Gemini API key." },
    { area: "Understanding", what: "Watching a TikTok, Instagram or LinkedIn video by its link", state: "NOT SUPPORTED", why: "These networks do not let a program hand their videos to an AI model, and downloading them is not allowed." },
    pub("instagram", "Instagram"), pub("tiktok", "TikTok"), pub("youtube", "YouTube"), pub("linkedin", "LinkedIn, your personal profile", "personal"), { ...pub("linkedin", "LinkedIn, your company page", "organization"), ...(has("linkedin", "organization") ? {} : { why: COMPANY_PAGE_HOW }) },
  ];
}

const words = (q: string) => q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
async function one(userId: string, i: z.infer<typeof searchSchema>, platform: Network): Promise<NetworkAnswer> {
  const at = new Date().toISOString(), none = (state: Capability, why: string): NetworkAnswer => ({ platform, state, why, hits: [], words: [], source: null, at }), days = PERIODS[i.period];
  const saved = async (): Promise<Hit[]> => (await prisma.videoReference.findMany({ where: { brandId: i.brandId, platform }, orderBy: { createdAt: "desc" }, take: 60 })).filter((r) => { const t = `${r.title} ${r.author ?? ""}`.toLowerCase(); return words(i.query).some((w) => t.includes(w)); }).slice(0, 12)
    .map((r) => { const m = r.metrics as { views?: number; likes?: number; comments?: number; publishedAt?: string } | null; return { platform, url: r.url ?? "", title: r.title, author: r.author, publishedAt: m?.publishedAt ?? null, seconds: null, views: m?.views ?? null, likes: m?.likes ?? null, comments: m?.comments ?? null, externalId: r.externalId, source: r.metricsSource ? `saved link; figures ${r.metricsSource}` : "saved link", canWatch: false }; });
  if (platform === "youtube") {
    if (!(await getYoutubeKey())) return none("REQUIRES CREDENTIALS", "YouTube search needs a free key from Google.");
    const r = await discoverYoutube(userId, { brandId: i.brandId, query: i.query, region: i.region, period: i.period, length: i.length, limit: 24, ...(i.language ? { language: i.language } : {}), ...(i.minViews ? { minViews: i.minViews } : {}) });
    return { platform, state: "WORKING", why: null, source: r.source, at: r.at, words: [], hits: r.videos.map((v) => ({ platform, url: v.url, title: v.title, author: v.author, publishedAt: v.publishedAt, seconds: v.seconds, views: v.views, likes: v.likes, comments: v.comments, externalId: v.externalId, source: r.source, canWatch: true })) };
  }
  if (platform === "tiktok") {
    if (!(await tiktokConnected(i.brandId))) return none("REQUIRES CREDENTIALS", "Sign in with TikTok once. No approval is needed.");
    const r = await searchTikTok(i.brandId, { query: i.query, country: i.region, days: days ?? 30 });
    return { platform, state: "WORKING", why: r.notes.join(" ") || (r.videos.length ? null : "TikTok tells a program what people search for and which hashtags fit, not which videos other people made. Press a word to look for it everywhere, or paste the link of a TikTok video you like."), source: "TikTok Social MCP", at, words: r.words, hits: r.videos.map((v) => ({ platform, ...v, seconds: null, externalId: v.url.match(/(\d{8,})/)?.[1] ?? null, source: "TikTok Social MCP", canWatch: false })) };
  }
  if (platform === "instagram") {
    const raw = await getSecretSetting("instagram.discovery"); if (!raw) return { ...none("REQUIRES PLATFORM APPROVAL", IG_WHY), hits: await saved() };
    return { platform, state: "WORKING", why: null, source: "Instagram Graph API", at, words: [], hits: await searchInstagram(JSON.parse(raw), i.query) };
  }
  if (platform === "linkedin") return { ...none("NOT SUPPORTED", LI_WHY), hits: await saved() };
  // Reddit, and beside it the technical community that does have an open search. Each hit names where it comes from.
  const hn = (await readSource({ name: "Hacker News", route: `hn:search:${i.query}` }, new Date()).catch(() => [])).slice(0, 12).map((r): Hit => ({ platform: "hackernews", url: r.url, title: r.title, author: r.creator ?? null, publishedAt: r.publishedAt?.toISOString() ?? null, seconds: null, views: null, likes: r.figures.find((f) => /point/i.test(f.name))?.value ?? null, comments: r.figures.find((f) => /comment/i.test(f.name))?.value ?? null, externalId: null, source: "Hacker News (not Reddit)", canWatch: false }));
  return { ...none("REQUIRES PLATFORM APPROVAL", RD_WHY), hits: [...(await saved()), ...hn], source: hn.length ? "Hacker News" : null };
}
/** A hashtag's top posts, or, when a query starts with @, the latest posts of that professional account. */
async function searchInstagram(c: { token: string; userId: string }, query: string): Promise<Hit[]> {
  const base = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION ?? "v25.0"}`, get = async <T>(p: string): Promise<T> => { const r = await fetch(`${base}${p}`, { headers: { authorization: `Bearer ${c.token}` }, redirect: "error", signal: AbortSignal.timeout(20_000) }), d = await r.json().catch(() => ({})) as T & { error?: { message?: string } }; if (!r.ok) throw new AppError(`Instagram: ${d.error?.message?.slice(0, 200) ?? `answer ${r.status}`}`, 502, "instagram_error"); return d; };
  type M = { id: string; caption?: string; permalink?: string; timestamp?: string; like_count?: number; comments_count?: number; view_count?: number };
  const hit = (m: M, author: string | null): Hit => ({ platform: "instagram", url: m.permalink!, title: (m.caption ?? "").replace(/\s+/g, " ").slice(0, 200) || "Post without a caption", author, publishedAt: m.timestamp ? new Date(m.timestamp).toISOString() : null, seconds: null, views: m.view_count ?? null, likes: m.like_count ?? null, comments: m.comments_count ?? null, externalId: m.id, source: "Instagram Graph API", canWatch: false });
  const who = /^@([\w.]{2,30})$/.exec(query.trim())?.[1], me = encodeURIComponent(c.userId);
  if (who) { const r = await get<{ business_discovery?: { media?: { data: M[] } } }>(`/${me}?fields=${encodeURIComponent(`business_discovery.username(${who}){media.limit(20){id,caption,permalink,timestamp,like_count,comments_count,view_count}}`)}`); return (r.business_discovery?.media?.data ?? []).filter((m) => m.permalink).map((m) => hit(m, `@${who}`)); }
  const tag = query.toLowerCase().replace(/[^\p{L}\p{N}_]/gu, ""), id = (await get<{ data: Array<{ id: string }> }>(`/ig_hashtag_search?user_id=${me}&q=${encodeURIComponent(tag)}`)).data[0]?.id; if (!id) return [];
  return (await get<{ data: M[] }>(`/${id}/top_media?user_id=${me}&fields=id,caption,permalink,timestamp,like_count,comments_count&limit=25`)).data.filter((m) => m.permalink).map((m) => hit(m, null));
}

/** Asks every chosen network separately. One that fails says so and does not stop the others. */
export async function searchTrends(userId: string, raw: z.input<typeof searchSchema>): Promise<{ query: string; answers: NetworkAnswer[] }> {
  const i = searchSchema.parse(raw); if (!(await prisma.brand.findFirst({ where: { id: i.brandId, ownerId: userId, archivedAt: null } }))) throw new AppError("Workspace not found.", 404, "not_found");
  return { query: i.query, answers: await Promise.all([...new Set(i.networks)].map((n) => one(userId, i, n).catch((e): NetworkAnswer => ({ platform: n, state: "WORKING", why: `No result this time: ${(e as Error).message}`, hits: [], words: [], source: null, at: new Date().toISOString() })))) };
}

/** A post an assistant found on the public web. The link is kept; its figures carry the assistant's name and are not treated as checked. */
export const findingSchema = z.object({ url: z.string().url().max(1000), title: z.string().trim().min(3).max(300), creator: z.string().trim().max(120).optional(), published: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), views: z.number().int().min(0).optional(), likes: z.number().int().min(0).optional(), comments: z.number().int().min(0).optional() });
export async function saveFinding(userId: string, brandId: string, f: z.infer<typeof findingSchema>, by: string) {
  const m = metricsSchema.parse({ views: f.views, likes: f.likes, comments: f.comments, ...(f.published ? { publishedAt: `${f.published}T00:00:00.000Z` } : {}) }), any = Object.values(m).some((v) => v !== undefined);
  return addReference(userId, { brandId, url: f.url, title: f.title, rights: "reference_only", ...(f.creator ? { author: f.creator } : {}), ...(any ? { metrics: m, figuresFrom: `reported by ${by.slice(0, 40)}, not checked` } : {}) });
}
