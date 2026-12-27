/**
 * Keys for an outside assistant (Claude) and the tools such a key can call.
 *
 * A key belongs to one owner and one workspace and can do only what its scopes name. It starts in rehearsal:
 * scheduling and publishing answer with what would happen and send nothing. Every call is recorded; a call
 * repeated with the same idempotency key returns the first answer and does nothing twice. Revoking is immediate.
 * A key can never approve a piece that speaks about the law: that always waits for a person.
 */
import { createHash, randomBytes } from "node:crypto";
import { prisma, type ApiToken, type Prisma } from "@sm/db";
import { z } from "zod";
import { AppError } from "./connections";
import { audit } from "./audit";
import { AGENTS, FORMATS, capabilityMatrix, type AgentPlatform, type FormatId } from "./agents";
import { autopilotOf, cancelCampaign, decideItem, destinationRefused, getCampaign, itemVersions, restoreItemVersion, rewriteItem, startCampaign } from "./campaign";
import { latestResearch } from "./trends";
import { spending } from "./routing";
/** An assistant that loaded the tools before a change sends a new list as text: the same list, read the same way. */
export const listFromText = (v: unknown): unknown => { if (typeof v !== "string") return v; try { return JSON.parse(v); } catch { return v; } };

export const API_SCOPES = {
  research: "Read the research the AI Brain has collected",
  generate: "Start content from an instruction",
  write: "Write the content itself: read your business knowledge and hand in the texts, which you then approve",
  preview: "Read campaigns, pieces, checks, previews and connected accounts",
  approve: "Approve a finished piece (never one that speaks about the law)",
  schedule: "Give an approved piece a time on a connected account",
  publish: "Send an approved piece now through the queue",
  cancel: "Stop a campaign or withdraw a scheduled piece",
  analytics: "Read publication status, links and verified metrics",
} as const;
export type ApiScope = keyof typeof API_SCOPES;
const SCOPES = Object.keys(API_SCOPES) as [ApiScope, ...ApiScope[]];
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const J = (v: unknown) => JSON.parse(JSON.stringify(v ?? null)) as Prisma.InputJsonValue;

export const apiTokenSchema = z.object({
  brandId: z.string().min(1), name: z.string().trim().min(2).max(60),
  scopes: z.array(z.enum(SCOPES)).min(1).max(SCOPES.length).transform((a) => [...new Set(a)]),
  /** Live keys really schedule and publish. Off unless the owner turns it on for this key. */ live: z.boolean().default(false),
  spendLimitUsd: z.number().min(0).max(1000).default(0),
  expiresInDays: z.number().int().min(1).max(365).default(90),
});

/** Creates a key. The key itself is returned once and never stored; only its hash is. */
export async function createApiToken(userId: string, input: z.infer<typeof apiTokenSchema>): Promise<{ token: string; id: string; hint: string }> {
  const brand = await prisma.brand.findFirst({ where: { id: input.brandId, ownerId: userId, archivedAt: null } });
  if (!brand) throw new AppError("Workspace not found.", 404, "not_found");
  if (input.live && !input.scopes.some((s) => s === "schedule" || s === "publish")) throw new AppError("A live key is only needed for scheduling or publishing. Leave it in rehearsal.", 422, "token_live_unneeded");
  if (await prisma.apiToken.count({ where: { ownerId: userId, revokedAt: null, clientId: null } }) >= 20) throw new AppError("You have 20 active keys. Revoke one first.", 409, "token_limit");
  const token = `igr_${randomBytes(32).toString("base64url")}`, hint = `${token.slice(0, 8)}…${token.slice(-4)}`;
  const row = await prisma.apiToken.create({ data: { ownerId: userId, brandId: brand.id, name: input.name, tokenHash: sha(token), hint, scopes: input.scopes, live: input.live, spendLimitUsd: input.spendLimitUsd, expiresAt: new Date(Date.now() + input.expiresInDays * 86_400_000) } });
  await audit({ actorUserId: userId, brandId: brand.id, action: "api_token.create", targetType: "ApiToken", targetId: row.id, details: { scopes: input.scopes, live: input.live, spendLimitUsd: input.spendLimitUsd } });
  return { token, id: row.id, hint };
}
const view = (t: ApiToken) => ({ id: t.id, name: t.name, hint: t.hint, brandId: t.brandId, scopes: t.scopes, live: t.live, spendLimitUsd: t.spendLimitUsd, connected: t.clientId !== null, expiresAt: t.clientId ? t.refreshExpiresAt : t.expiresAt, revokedAt: t.revokedAt, lastUsedAt: t.lastUsedAt, createdAt: t.createdAt });
export async function listApiTokens(userId: string, brandId: string) { return (await prisma.apiToken.findMany({ where: { ownerId: userId, brandId }, orderBy: { createdAt: "desc" }, take: 50 })).map(view); }
export async function revokeApiToken(userId: string, id: string) {
  const t = await prisma.apiToken.findFirst({ where: { id, ownerId: userId } }); if (!t) throw new AppError("Key not found.", 404, "not_found");
  if (!t.revokedAt) { await prisma.apiToken.update({ where: { id }, data: { revokedAt: new Date() } }); await audit({ actorUserId: userId, brandId: t.brandId, action: "api_token.revoke", targetType: "ApiToken", targetId: id }); }
  return { revoked: true };
}
export async function listApiCalls(userId: string, tokenId: string, take = 50) {
  const t = await prisma.apiToken.findFirst({ where: { id: tokenId, ownerId: userId } }); if (!t) throw new AppError("Key not found.", 404, "not_found");
  return prisma.apiCall.findMany({ where: { tokenId }, orderBy: { createdAt: "desc" }, take: Math.min(take, 200), select: { id: true, tool: true, status: true, rehearsal: true, idempotencyKey: true, result: true, createdAt: true } });
}

export interface ApiContext { /** The key's name: "Claude", "ChatGPT" or what the owner called it. */ name: string; tokenId: string; ownerId: string; brandId: string; scopes: ApiScope[]; live: boolean; spendLimitUsd: number }
/** Who is calling. A missing, unknown, expired or revoked key gets the same answer. */
export async function authenticateApiToken(bearer: string | null | undefined): Promise<ApiContext> {
  const m = /^Bearer\s+(igr_[A-Za-z0-9_-]{20,80})$/.exec(bearer ?? ""), t = m ? await prisma.apiToken.findUnique({ where: { tokenHash: sha(m[1]!) }, include: { brand: { select: { archivedAt: true, ownerId: true } } } }) : null;
  if (!t || t.revokedAt || (t.expiresAt && t.expiresAt.getTime() < Date.now()) || t.brand.archivedAt || t.brand.ownerId !== t.ownerId) throw new AppError("This key is not valid.", 401, "token_invalid");
  if (!t.lastUsedAt || Date.now() - t.lastUsedAt.getTime() > 60_000) await prisma.apiToken.update({ where: { id: t.id }, data: { lastUsedAt: new Date() } });
  return { name: t.name, tokenId: t.id, ownerId: t.ownerId, brandId: t.brandId, scopes: t.scopes as ApiScope[], live: t.live, spendLimitUsd: t.spendLimitUsd };
}

// ---------- tools ----------
const idem = z.string().trim().min(8).max(100).regex(/^[A-Za-z0-9._:-]+$/);
const S = { str: (d: string, max = 200) => ({ type: "string", description: d, maxLength: max }), key: { type: "string", description: "A value you choose and repeat if you retry this same request, so it is never done twice. 8 to 100 letters, digits, dots, dashes.", minLength: 8, maxLength: 100 } };
interface Tool<A> { scope: ApiScope; title: string; description: string; args: z.ZodType<A>; schema: object; mutates: boolean; run: (c: ApiContext, a: A, app: string) => Promise<Record<string, unknown>> }
const tool = <A>(t: Tool<A>) => t as Tool<unknown>;
const refuse = (message: string, code: string, status = 409) => new AppError(message, status, code);

type Qc = { checks?: Array<{ name: string; ok: boolean | null; level: string; detail: string }>; education?: { score: number; threshold: number; passed: boolean; mandatory: string[] }; legal?: { needed: boolean; verified: boolean } } | null;
async function myItem(c: ApiContext, itemId: string) {
  const i = await prisma.campaignItem.findFirst({ where: { id: itemId, brandId: c.brandId, brand: { ownerId: c.ownerId } } });
  if (!i) throw new AppError("Piece not found in this workspace.", 404, "not_found");
  return i;
}
async function publishable(c: ApiContext, item: { platform: string; format: string; brief: unknown }, accountId: string) {
  const account = await prisma.socialAccount.findFirst({ where: { id: accountId, brandId: c.brandId, status: "connected" } });
  if (!account) throw refuse("Pick a connected account of this workspace (see the accounts tool).", "item_bad_account", 400);
  const wrong = destinationRefused(item, account); if (wrong) throw refuse(wrong, "item_wrong_destination", 422);
  const route = (await capabilityMatrix(c.brandId)).find((r) => r.platform === item.platform && r.format === item.format);
  if (account.provider !== AGENTS[item.platform as AgentPlatform].provider || route?.route !== "publish") throw refuse(route?.why ?? "This piece cannot be published directly on that account. Its files can be posted by hand.", "item_export_only", 422);
  return account;
}
/** Scheduling and publishing share everything except the time. */
async function send(c: ApiContext, a: { itemId: string; accountId: string }, at: Date, app: string, what: "schedule" | "publish") {
  const item = await myItem(c, a.itemId), brand = await prisma.brand.findUniqueOrThrow({ where: { id: c.brandId } });
  if (item.status !== "approved") throw refuse(item.status === "scheduled" ? "This piece is already scheduled." : "Only an approved piece can be sent. Approve it first (a piece that speaks about the law is approved by a person in the app).", "item_not_approved");
  if (autopilotOf(brand).paused) throw refuse("Autopilot is stopped in this workspace: nothing can be scheduled until the owner resumes it.", "autopilot_stopped");
  if (at.getTime() < Date.now() + 30_000 && what === "schedule") throw refuse("Choose a time in the future.", "bad_time", 400);
  const account = await publishable(c, item, a.accountId), plan = { itemId: item.id, platform: item.platform, format: item.format, language: item.language, account: { id: account.id, name: account.displayName }, at: at.toISOString(), timezone: brand.timezone, files: item.mediaIds.length };
  if (!c.live) return { rehearsal: true, sent: false, would: plan, note: "Rehearsal: every check that a real send makes was made, and nothing was scheduled or published. The owner can create a live key in the app." };
  const done = await decideItem(c.ownerId, item.id, { decision: "approve", accountId: account.id, scheduledAt: at.toISOString(), timezone: brand.timezone });
  return { rehearsal: false, sent: true, scheduledFor: done.scheduledFor?.toISOString() ?? null, postId: done.postId, statusUrl: `${app}/autopilot/${item.campaignId}`, note: "The piece is in the app's queue. It counts as published only when the network returns its own id; read that with the analytics tool." };
}

// ---------- finding content (Update 017) ----------
const NET = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", linkedin: "LinkedIn", reddit: "Reddit" } as const;
const NET_WHAT: Record<keyof typeof NET, string> = {
  youtube: "Searches YouTube through its official API, most viewed first, with the figures YouTube gives.",
  instagram: "Searches Instagram through Meta's official API: a hashtag, or @name for a professional account's latest posts. Works after the owner set up a Meta app.",
  tiktok: "Reads what people search for on TikTok and the hashtags TikTok suggests for the subject, after the owner signed in with TikTok. TikTok gives no other people's videos by subject: find those on the public web and hand the links in with save_findings.",
  linkedin: "LinkedIn lets no program search other people's posts, so this returns only links saved before. Search the public web yourself and hand links in with save_findings.",
  reddit: "Reddit needs Reddit's approval; until then this returns saved links and, named as such, Hacker News discussions.",
};
const findArgs = z.object({ topic: z.string().trim().min(2).max(120), country: z.string().regex(/^[A-Z]{2}$/).default("IT"), language: z.string().regex(/^[a-z]{2}$/).optional(), published: z.enum(["24h", "7d", "30d", "90d", "all"]).default("30d"), duration: z.enum(["short", "medium", "long", "any"]).default("any"), min_views: z.number().int().min(0).optional() });
const FIND_SCHEMA = { type: "object", required: ["topic"], properties: { topic: { type: "string", maxLength: 120, description: "The subject, two to five words." }, country: { type: "string", description: "Two-letter country code, default IT." }, language: { type: "string", description: "Two-letter language code." }, published: { type: "string", enum: ["24h", "7d", "30d", "90d", "all"], description: "all finds content that stays useful for years." }, duration: { type: "string", enum: ["short", "medium", "long", "any"] }, min_views: { type: "integer", minimum: 0 } } };
async function findOn(c: ApiContext, a: z.infer<typeof findArgs>, networks: Array<keyof typeof NET>) {
  const { searchTrends } = await import("./trendsearch"), r = await searchTrends(c.ownerId, { brandId: c.brandId, query: a.topic, networks, region: a.country, period: a.published, length: a.duration, ...(a.language ? { language: a.language } : {}), ...(a.min_views ? { minViews: a.min_views } : {}) });
  return { topic: r.query, networks: r.answers.map((x) => ({ network: x.platform, state: x.state, why: x.why, source: x.source, readAt: x.at, trendingSearches: x.words, results: x.hits.map((h) => ({ platform: h.platform, url: h.url, title: h.title, creator: h.author, published: h.publishedAt, seconds: h.seconds, views: h.views, likes: h.likes, comments: h.comments, source: h.source, canBeWatched: h.canWatch })) })), basis: "Figures as each source returned them. No video was watched by this search." };
}
async function myReference(c: ApiContext, id: string) { const r = await prisma.videoReference.findFirst({ where: { id, brandId: c.brandId, brand: { ownerId: c.ownerId } } }); if (!r) throw new AppError("Reference not found in this workspace.", 404, "not_found"); return r; }
async function destinations(c: ApiContext, pages: boolean) { return (await prisma.socialAccount.findMany({ where: { brandId: c.brandId }, orderBy: { createdAt: "asc" }, select: { id: true, provider: true, accountType: true, displayName: true, status: true } })).filter((a) => /^(organization|page)$/.test(a.accountType ?? "") === pages).map((a) => ({ id: a.id, network: a.provider, name: a.displayName, connected: a.status === "connected" })); }

export const API_TOOLS: Record<string, Tool<unknown>> = {
  research: tool({ scope: "research", mutates: false, title: "Read research", description: "The latest items the AI Brain collected for this workspace, with their source. Titles and descriptions only: no video or page was watched in full unless an item says so.",
    args: z.object({ limit: z.number().int().min(1).max(40).default(15) }), schema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 40 } } },
    run: async (c, a) => ({ items: (await latestResearch(c.brandId, a.limit)).map((r) => ({ title: r.title, url: r.url, source: r.source, published: r.publishedAt?.toISOString().slice(0, 10) ?? null, why: r.relevance ?? null })), basis: "Titles and descriptions as published by each source." }) }),
  accounts: tool({ scope: "preview", mutates: false, title: "List connected accounts", description: "The connected social accounts of this workspace, and for each platform which kinds of content can be published directly and which are prepared as files to post by hand.",
    args: z.object({}), schema: { type: "object", properties: {} },
    run: async (c) => {
      const [accounts, routes] = await Promise.all([prisma.socialAccount.findMany({ where: { brandId: c.brandId }, select: { id: true, provider: true, accountType: true, displayName: true, status: true } }), capabilityMatrix(c.brandId)]);
      return { accounts: accounts.map((x) => ({ id: x.id, network: x.provider, ...(x.provider === "linkedin" ? { kind: x.accountType === "organization" ? "company page" : "personal profile" } : {}), name: x.displayName, connected: x.status === "connected" })), canPublish: routes.filter((r) => r.route === "publish").map((r) => `${r.platform}: ${FORMATS[r.format as FormatId].label}`), preparedAsFiles: routes.filter((r) => r.route !== "publish").length, liveKey: c.live };
    } }),
  create_content: tool({ scope: "generate", mutates: true, title: "Create content from an instruction", description: "Starts the whole run from one instruction in plain words (what to make, for which platforms, in which languages): research, plan, writing, fact and quality checks, video rendering, previews. Returns at once with a campaign id; the work takes minutes to hours. Read progress with the status tool. Nothing is published by this tool.",
    args: z.object({ instruction: z.string().trim().min(12).max(1500), idempotency_key: idem }), schema: { type: "object", required: ["instruction", "idempotency_key"], properties: { instruction: S.str("What to make, in plain words.", 1500), idempotency_key: S.key } },
    run: async (c, a, app) => {
      const spent = await spending(c.brandId);
      if (c.spendLimitUsd > 0 && spent.month >= c.spendLimitUsd) throw refuse(`This key's spending limit for the month ($${c.spendLimitUsd.toFixed(2)}) is reached.`, "token_spend_limit", 402);
      const camp = await startCampaign(c.ownerId, c.brandId, a.instruction, "manual", { fromInstruction: true });
      return { campaignId: camp.id, status: camp.status, previewUrl: `${app}/autopilot/${camp.id}`, spending: c.spendLimitUsd > 0 ? `Paid models may be used inside the workspace's own limits and this key's $${c.spendLimitUsd.toFixed(2)} a month.` : "This key allows no spending: only models that cost nothing per use are asked, as the workspace's settings define them.", note: "Nothing is published. Each piece waits in the Approval Centre." };
    } }),
  // Update 013: the manual workflow (discover, generate from a reference, change, versions) for an outside assistant.
  find_videos: tool({ scope: "research", mutates: false, title: "Search for reference videos", description: "Searches YouTube through its official API for videos on a topic, most viewed first, with the figures YouTube gives. Needs the owner's YouTube key; without it the tool says so and finds nothing. Other networks are not searched. Titles and figures only: no video is watched.",
    args: z.object({ topic: z.string().trim().min(2).max(120), country: z.string().regex(/^[A-Z]{2}$/).default("IT"), language: z.string().regex(/^[a-z]{2}$/).optional(), published: z.enum(["24h", "7d", "30d", "90d", "all"]).default("30d"), duration: z.enum(["short", "medium", "long", "any"]).default("any"), min_views: z.number().int().min(0).optional() }),
    schema: { type: "object", required: ["topic"], properties: { topic: S.str("The subject to search for.", 120), country: { type: "string", description: "Two-letter country code, default IT." }, language: { type: "string", description: "Two-letter language code." }, published: { type: "string", enum: ["24h", "7d", "30d", "90d", "all"] }, duration: { type: "string", enum: ["short", "medium", "long", "any"] }, min_views: { type: "integer", minimum: 0 } } },
    run: async (c, a) => { const { discoverYoutube, getYoutubeKey } = await import("./viral"); if (!(await getYoutubeKey())) return { available: false, videos: [], note: "YouTube search needs the owner's free YouTube Data API key (Integrations page). A link can still be saved with save_reference." };
      const r = await discoverYoutube(c.ownerId, { brandId: c.brandId, query: a.topic, region: a.country, period: a.published, length: a.duration, limit: 20, ...(a.language ? { language: a.language } : {}), ...(a.min_views ? { minViews: a.min_views } : {}) });
      return { available: true, source: r.source, readAt: r.at, videos: r.videos.map((v) => ({ url: v.url, title: v.title, creator: v.author, published: v.publishedAt, seconds: v.seconds, views: v.views, likes: v.likes, comments: v.comments })), basis: "Figures as YouTube returned them. No video was watched." }; } }),
  // Update 017: trends on every network, watching a reference, editions for every account.
  ...Object.fromEntries((["youtube", "instagram", "tiktok", "linkedin", "reddit"] as const).map((n) => [`discover_${n}`, tool({ scope: "research", mutates: false, title: `Find content on ${NET[n]}`, description: `${NET_WHAT[n]} Answers with state (WORKING, REQUIRES CREDENTIALS, REQUIRES PLATFORM APPROVAL, NOT SUPPORTED) and the reason. Results are only from ${NET[n]}${n === "reddit" ? " or, named as such, Hacker News" : ""}.`, args: findArgs, schema: FIND_SCHEMA, run: async (c, a) => findOn(c, a, [n]) })])),
  discover_all_platforms: tool({ scope: "research", mutates: false, title: "Find content on every network", description: "Asks YouTube, TikTok, Instagram, LinkedIn and Reddit separately and returns each network's own results or the reason it gave none. For a network that returns nothing, search the public web yourself for recent well-performing posts of that network on the subject and hand their links in with save_findings.", args: findArgs, schema: FIND_SCHEMA, run: async (c, a) => findOn(c, a, ["youtube", "tiktok", "instagram", "linkedin", "reddit"]) }),
  save_findings: tool({ scope: "generate", mutates: true, title: "Hand in posts you found on the web", description: "For networks the app cannot search (LinkedIn, Instagram, Reddit): posts you found on the public web. Give only real links you opened or saw in search results. Leave a figure out when you did not see it; never estimate one. The app marks your figures as reported by you and not checked.",
    args: z.object({ items: z.array(z.unknown()).min(1).max(20), idempotency_key: idem }), schema: { type: "object", required: ["items", "idempotency_key"], properties: { items: { type: "array", minItems: 1, maxItems: 20, items: { type: "object", required: ["url", "title"], properties: { url: { type: "string" }, title: { type: "string" }, creator: { type: "string" }, published: { type: "string", description: "YYYY-MM-DD" }, views: { type: "integer" }, likes: { type: "integer" }, comments: { type: "integer" } } } }, idempotency_key: S.key } },
    run: async (c, a) => { const { findingSchema, saveFinding } = await import("./trendsearch"), saved = []; for (const it of a.items) { const p = findingSchema.safeParse(it); if (!p.success) { saved.push({ refused: p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }); continue; } try { const r = await saveFinding(c.ownerId, c.brandId, p.data, c.name); saved.push({ referenceId: r.id, platform: r.platform, url: r.url }); } catch (e) { if (!(e instanceof AppError)) throw e; saved.push({ url: p.data.url, refused: e.message }); } } return { saved }; } }),
  analyse_reference: tool({ scope: "research", mutates: true, title: "Watch a reference video", description: "Has Gemini watch a public YouTube video (by its address, nothing is downloaded): opening, explanation, scenes with times, demonstrations, software, claims, ending, and apart from that judgements about level, weaknesses and how to do better. Give reference_id or url. Watching takes one to three minutes: call reference_details until status is analysed or failed.",
    args: z.object({ reference_id: z.string().optional(), url: z.string().url().max(1000).optional(), idempotency_key: idem }).refine((x) => x.reference_id || x.url, { message: "Give reference_id or url." }), schema: { type: "object", required: ["idempotency_key"], properties: { reference_id: { type: "string" }, url: { type: "string" }, idempotency_key: S.key } },
    run: async (c, a) => { const { addReference } = await import("./viral"), { watchReference } = await import("./watch"), id = a.reference_id ?? (await addReference(c.ownerId, { brandId: c.brandId, url: a.url!, rights: "reference_only" })).id; await myReference(c, id); return { referenceId: id, status: (await watchReference(c.ownerId, id)).status, next: "Call reference_details with this referenceId in about a minute." }; } }),
  reference_details: tool({ scope: "preview", mutates: false, title: "Read one reference", description: "One saved reference: its public figures with their source, how much is really known about it, and what was seen when it was watched.", args: z.object({ reference_id: z.string().min(1) }), schema: { type: "object", required: ["reference_id"], properties: { reference_id: { type: "string" } } },
    run: async (c, a, app) => { const r = await myReference(c, a.reference_id), { referenceBasis } = await import("./manual"), { cannotWatch, watchedOf } = await import("./watch"), w = watchedOf(r); return { referenceId: r.id, platform: r.platform, url: r.url, title: r.title, creator: r.author, figures: r.metrics ?? null, figuresFrom: r.metricsSource, status: r.status, error: r.error, known: referenceBasis(r), canBeWatched: cannotWatch(r) ?? true, watched: w ? { observed: w.observed, inferred: w.inferred, by: w.model, at: w.at } : null, openUrl: `${app}/create?reference=${r.id}` }; } }),
  list_personal_profiles: tool({ scope: "preview", mutates: false, title: "List personal profiles", description: "The connected accounts that are a person's own.", args: z.object({}), schema: { type: "object", properties: {} }, run: async (c) => ({ profiles: await destinations(c, false) }) }),
  list_company_pages: tool({ scope: "preview", mutates: false, title: "List company pages", description: "The connected company pages. An empty list means that no company page is connected yet.", args: z.object({}), schema: { type: "object", properties: {} }, run: async (c) => { const pages = await destinations(c, true); return { pages, ...(pages.length ? {} : { note: "No company page is connected. The owner adds it in BrightBean and then refreshes the accounts in iGerald." }) }; } }),
  capabilities: tool({ scope: "preview", mutates: false, title: "What works today", description: "Every network and function with its real state: WORKING, REQUIRES CREDENTIALS, REQUIRES PLATFORM APPROVAL, NOT SUPPORTED or NOT IMPLEMENTED, and why.", args: z.object({}), schema: { type: "object", properties: {} }, run: async (c) => ({ capabilities: await (await import("./trendsearch")).capabilityBoard(c.brandId) }) }),
  generate_platform_editions: tool({ scope: "write", mutates: true, title: "Make a version for every connected account", description: "YOU write. Starts one run with a separate piece for each connected account: Instagram Reel, TikTok video, YouTube Short, LinkedIn personal profile and LinkedIn company page, each in its own words. Returns the first writing task; continue with write_submit. Finished pieces wait in the owner's Approval Centre.",
    args: z.object({ reference_id: z.string().optional(), how: z.string().trim().max(400).default(""), languages: z.array(z.enum(["en", "it"])).min(1).max(2).default(["en", "it"]), only: z.array(z.enum(["instagram", "tiktok", "youtube", "linkedin_personal", "linkedin_company"])).min(1).optional(), choices: z.object({ keepSubject: z.boolean().optional(), similarPacing: z.boolean().optional(), depth: z.enum(["same", "technical", "beginner"]).optional(), demonstration: z.boolean().optional(), length: z.enum(["same", "shorter", "longer"]).optional() }).optional(), idempotency_key: idem }).refine((x) => x.reference_id || x.how.length > 2, { message: "Give reference_id or say what to make in how." }),
    schema: { type: "object", required: ["idempotency_key"], properties: { reference_id: { type: "string" }, how: S.str("What the owner wants.", 400), languages: { type: "array", items: { type: "string", enum: ["en", "it"] } }, only: { type: "array", items: { type: "string", enum: ["instagram", "tiktok", "youtube", "linkedin_personal", "linkedin_company"] }, description: "Leave out for all connected accounts. linkedin_company can be prepared before the page is connected." }, choices: { type: "object", properties: { keepSubject: { type: "boolean" }, similarPacing: { type: "boolean" }, depth: { type: "string", enum: ["same", "technical", "beginner"] }, demonstration: { type: "boolean" }, length: { type: "string", enum: ["same", "shorter", "longer"] } } }, idempotency_key: S.key } },
    run: async (c, a, app) => { const { generateFromReference } = await import("./manual"), { nextForAssistant } = await import("./assistant-writer"), acc = await prisma.socialAccount.findMany({ where: { brandId: c.brandId, status: "connected" }, select: { provider: true, accountType: true } });
      const out = { instagram: "instagram_reel", tiktok: "tiktok_video", youtube: "youtube_short", linkedin_personal: "linkedin_post", linkedin_company: "linkedin_company_post" } as const, all = [...new Set(acc.flatMap((x) => (x.provider === "linkedin" ? [x.accountType === "organization" ? "linkedin_company" : "linkedin_personal"] : x.provider in out ? [x.provider] : [])))] as Array<keyof typeof out>, want = a.only ?? all;
      if (!want.length) throw refuse("No social account is connected. Name the networks in only.", "no_accounts", 422);
      const g = await generateFromReference(c.ownerId, { brandId: c.brandId, referenceId: a.reference_id ?? null, how: a.how, languages: a.languages, outputs: want.map((w) => out[w]), writer: "assistant", ...(a.choices ? { choices: a.choices } : {}) }, c.name);
      return { ...(await nextForAssistant(c.ownerId, c.brandId, g.campaignId)), networks: want, pieces: g.pieces, previewUrl: `${app}/autopilot/${g.campaignId}` }; } }),
  prepare_multiplatform_campaign: tool({ scope: "preview", mutates: false, title: "Rehearse a campaign's publication", description: "For every finished piece of a campaign: the account it belongs to, the time proposed, and whether it could go out. Sends, schedules and approves nothing.", args: z.object({ campaign_id: z.string().min(5).max(40), first_day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }), schema: { type: "object", required: ["campaign_id"], properties: { campaign_id: { type: "string" }, first_day: { type: "string", description: "YYYY-MM-DD; default tomorrow." } } },
    run: async (c, a) => { const { rehearsePublish } = await import("./manual"), items = await prisma.campaignItem.findMany({ where: { campaignId: a.campaign_id, brandId: c.brandId, status: { in: ["ready", "approved"] } }, orderBy: { index: "asc" } }), acc = await prisma.socialAccount.findMany({ where: { brandId: c.brandId } }), day0 = a.first_day ? new Date(`${a.first_day}T08:00:00Z`) : new Date(new Date().setUTCHours(8, 0, 0, 0) + 86_400_000), n = new Map<string, number>();
      if (!items.length) return { sent: 0, rows: [], note: "No finished piece in this campaign yet. Read its progress with status." };
      const rows = items.flatMap((i) => { const x = acc.find((y) => y.provider === AGENTS[i.platform as AgentPlatform].provider && !destinationRefused(i, y)); if (!x) return []; const k = n.get(x.id) ?? 0; n.set(x.id, k + 1); return [{ itemId: i.id, accountId: x.id, at: new Date(day0.getTime() + k * 86_400_000).toISOString() }]; }), done = rows.length ? (await rehearsePublish(c.ownerId, { brandId: c.brandId, rows })).rows : [];
      return { rehearsal: true, sent: 0, rows: items.map((i) => { const r = done.find((d) => d.itemId === i.id), x = acc.find((y) => y.id === r?.accountId); return { itemId: i.id, platform: i.platform, destination: (i.brief as { destination?: string }).destination ?? null, language: i.language, account: x?.displayName ?? null, proposedTime: r?.at ?? null, couldGoOut: r?.wouldSend ?? false, why: r ? r.why : "No connected account for this destination." }; }), note: "A rehearsal is not a publication. The owner approves and schedules in the app." }; } }),
  get_account_performance: tool({ scope: "analytics", mutates: false, title: "Read account performance", description: "The figures the networks really gave for the connected accounts, with their source and date. A missing figure is not zero: it was not given.", args: z.object({ days: z.number().int().min(1).max(365).default(30) }), schema: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 365 } } },
    run: async (c, a) => { const acc = await prisma.socialAccount.findMany({ where: { brandId: c.brandId }, select: { id: true, provider: true, accountType: true, displayName: true } }), tk = await import("./tiktok-social"), ownVideos = (await tk.tiktokConnected(c.brandId)) ? await tk.ownTikTok(c.brandId).catch(() => null) : null, m = await prisma.analyticsMetric.findMany({ where: { brandId: c.brandId, bucketTime: { gte: new Date(Date.now() - a.days * 86_400_000) }, value: { not: null } }, orderBy: { bucketTime: "desc" }, take: 1500 }); return { days: a.days, accounts: acc.map((x) => { const mine = m.filter((y) => y.socialAccountId === x.id), latest = new Map<string, { metric: string; scope: string; value: number | null; at: string; source: string }>(); for (const y of mine) { const k = `${y.scope}:${y.subjectId}:${y.metric}`; if (!latest.has(k)) latest.set(k, { metric: y.metric, scope: y.scope, value: y.value, at: y.bucketTime.toISOString(), source: y.source }); } return { id: x.id, network: x.provider, ...(x.provider === "linkedin" ? { kind: x.accountType === "organization" ? "company page" : "personal profile" } : {}), name: x.displayName, figures: [...latest.values()].slice(0, 40), ...(x.provider === "tiktok" && ownVideos ? { videos: ownVideos } : {}), ...(latest.size ? {} : { note: "This network has given no figures in this period." }) }; }) }; } }),
  save_reference: tool({ scope: "generate", mutates: true, title: "Save a video link as a reference", description: "Saves a YouTube, Instagram, TikTok, LinkedIn or Reddit link as a reference in this workspace and returns its id. Only the public title and creator are read. To have a YouTube video really watched, use analyse_reference.",
    args: z.object({ url: z.string().url().max(1000), idempotency_key: idem }), schema: { type: "object", required: ["url", "idempotency_key"], properties: { url: S.str("The video's address.", 1000), idempotency_key: S.key } },
    run: async (c, a, app) => { const { addReference } = await import("./viral"), r = await addReference(c.ownerId, { brandId: c.brandId, url: a.url, rights: "reference_only" }); return { referenceId: r.id, platform: r.platform, title: r.title, creator: r.author, basis: "Metadata only: the footage was not watched.", openUrl: `${app}/create?reference=${r.id}` }; } }),
  references: tool({ scope: "preview", mutates: false, title: "List saved references", description: "The reference videos saved in this workspace, newest first, each with how much is known about it (metadata only, or measured from a file the owner added).",
    args: z.object({ limit: z.number().int().min(1).max(50).default(20) }), schema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 50 } } },
    run: async (c, a) => { const { referenceBasis } = await import("./manual"), rows = await prisma.videoReference.findMany({ where: { brandId: c.brandId }, orderBy: { createdAt: "desc" }, take: a.limit }); return { references: rows.map((r) => ({ referenceId: r.id, platform: r.platform, url: r.url, title: r.title, creator: r.author, known: referenceBasis(r).basis })) }; } }),
  generate: tool({ scope: "generate", mutates: true, title: "Generate original content from a reference", description: "Makes the owner's own version of a saved reference (or of a plain description when no reference is given): chosen outputs, in English, Italian or both. Outputs: instagram_reel, tiktok_video, youtube_short, linkedin_post (personal profile), linkedin_company_post (company page), linkedin_carousel, linkedin_company_carousel, facebook_post. Returns at once with a campaign id; read progress with the status tool. Copies none of the reference's words, pictures, voice or branding. Nothing is published.",
    args: z.object({ reference_id: z.string().optional(), how: z.string().trim().max(400).default(""), languages: z.array(z.enum(["en", "it"])).min(1).max(2), outputs: z.array(z.string()).min(1).max(8), style: z.enum(["explained", "recorded", "auto"]).default("explained"), idempotency_key: idem }),
    schema: { type: "object", required: ["languages", "outputs", "idempotency_key"], properties: { reference_id: { type: "string", description: "From save_reference or references. Optional." }, how: S.str("How the owner wants their version made. May be empty.", 400), languages: { type: "array", items: { type: "string", enum: ["en", "it"] } }, outputs: { type: "array", items: { type: "string", enum: ["instagram_reel", "tiktok_video", "youtube_short", "linkedin_post", "linkedin_company_post", "linkedin_carousel", "linkedin_company_carousel", "facebook_post"] } }, style: { type: "string", enum: ["explained", "recorded", "auto"], description: "How a video is made: explained with diagrams, a recorded lesson, or the app's choice." }, idempotency_key: S.key } },
    run: async (c, a, app) => { const spent = await spending(c.brandId); if (c.spendLimitUsd > 0 && spent.month >= c.spendLimitUsd) throw refuse(`This key's spending limit for the month ($${c.spendLimitUsd.toFixed(2)}) is reached.`, "token_spend_limit", 402);
      const { generateFromReference } = await import("./manual"), g = await generateFromReference(c.ownerId, { brandId: c.brandId, referenceId: a.reference_id ?? null, how: a.how, languages: a.languages, outputs: a.outputs as never, style: a.style });
      return { campaignId: g.campaignId, pieces: g.pieces, instruction: g.instruction, previewUrl: `${app}/autopilot/${g.campaignId}`, note: "Nothing is published. Each piece waits for the owner." }; } }),
  change: tool({ scope: "generate", mutates: true, title: "Change a finished piece", description: "Tells the writer what to change in one finished piece, in plain words (for example: make the introduction more engaging). The present version is kept and can be restored. A video is made again. Nothing is published.",
    args: z.object({ itemId: z.string().min(1), change: z.string().trim().min(4).max(500), idempotency_key: idem }), schema: { type: "object", required: ["itemId", "change", "idempotency_key"], properties: { itemId: { type: "string" }, change: S.str("What to change, in plain words.", 500), idempotency_key: S.key } },
    run: async (c, a, app) => { const item = await myItem(c, a.itemId), r = await rewriteItem(c.ownerId, item.id, a.change); return { itemId: r.id, keptVersion: r.version, previewUrl: `${app}/autopilot/${item.campaignId}`, note: "Being written again. Read progress with the status tool." }; } }),
  write_start: tool({ scope: "write", mutates: true, title: "Write content yourself: start", description: "Use this when the owner asks you to make content: YOU are the writer. It starts a run in which the app gives you one writing task at a time (first the plan, then each piece) with the owner's business knowledge and the platform's rules. Returns the first task: answer it with write_submit, and go on until state is no longer 'write'. The app then checks the texts, makes the pictures and videos on the owner's server and keeps everything for the owner's approval. Outputs: instagram_reel, tiktok_video, youtube_short, linkedin_post (personal profile), linkedin_company_post (company page), linkedin_carousel, linkedin_company_carousel, facebook_post. Nothing is published. Costs nothing.",
    args: z.object({ how: z.string().trim().min(3).max(400), languages: z.array(z.enum(["en", "it"])).min(1).max(2), outputs: z.array(z.string()).min(1).max(8), reference_id: z.string().optional(), style: z.enum(["explained", "recorded", "auto"]).default("explained"), idempotency_key: idem }),
    schema: { type: "object", required: ["how", "languages", "outputs", "idempotency_key"], properties: { how: S.str("What the owner wants, in the owner's words.", 400), languages: { type: "array", items: { type: "string", enum: ["en", "it"] }, description: "One or both. Two languages make one edition of each piece per language." }, outputs: { type: "array", items: { type: "string", enum: ["instagram_reel", "tiktok_video", "youtube_short", "linkedin_post", "linkedin_company_post", "linkedin_carousel", "linkedin_company_carousel", "facebook_post"] } }, reference_id: { type: "string", description: "Optional, from save_reference or references." }, style: { type: "string", enum: ["explained", "recorded", "auto"], description: "How a video is made: explained with diagrams (default), a recorded lesson, or the app's choice." }, idempotency_key: S.key } },
    run: async (c, a, app) => { const { generateFromReference } = await import("./manual"), { nextForAssistant } = await import("./assistant-writer");
      const g = await generateFromReference(c.ownerId, { brandId: c.brandId, referenceId: a.reference_id ?? null, how: a.how, languages: a.languages, outputs: a.outputs as never, style: a.style, writer: "assistant" }, c.name);
      return { ...(await nextForAssistant(c.ownerId, c.brandId, g.campaignId)), previewUrl: `${app}/autopilot/${g.campaignId}` }; } }),
  write_next: tool({ scope: "write", mutates: false, title: "Write content yourself: next task", description: "The open writing task of a run that an assistant writes, or what the app is doing now. Without campaign_id: the newest such run, also one the owner started in the app and left for you.",
    args: z.object({ campaign_id: z.string().optional() }), schema: { type: "object", properties: { campaign_id: { type: "string" } } },
    run: async (c, a, app) => { const { assistantState, nextForAssistant } = await import("./assistant-writer"), s = await assistantState(c.ownerId, c.brandId, a.campaign_id); if (!s) return { state: "none", task: null, next: "No run is waiting for you. Start one with write_start." };
      return { ...(s.state === "wait" ? await nextForAssistant(c.ownerId, c.brandId, s.campaign_id) : s), previewUrl: `${app}/autopilot/${s.campaign_id}` }; } }),
  write_submit: tool({ scope: "write", mutates: true, title: "Write content yourself: hand in", description: "Hands in your answer to one writing task: exactly the JSON object its instructions ask for. The app checks it with fixed rules (facts, promises, length, repetition); if something is wrong you get one correction task that says what. Returns the next task. Never invent facts, results, prices or customers that the request does not give you.",
    args: z.object({ task_id: z.string().min(1), answer: z.union([z.record(z.string(), z.unknown()), z.string().max(60_000)]), sources: z.preprocess(listFromText, z.array(z.unknown()).max(4).optional()), idempotency_key: idem }), schema: { type: "object", required: ["task_id", "answer", "idempotency_key"], properties: { task_id: { type: "string" }, answer: { type: "object", description: "The JSON object the task's instructions describe.", additionalProperties: true }, sources: { type: "array", maxItems: 4, description: "The public pages you read for the figures and facts in this answer. The app opens each page and looks for the figures there; a figure it cannot find is refused. Needed whenever a scene shows a published figure.", items: { type: "object", required: ["title", "url"], properties: { title: { type: "string" }, url: { type: "string" } } } }, idempotency_key: S.key } },
    run: async (c, a, app) => { const { nextForAssistant, submitAssistantAnswer } = await import("./assistant-writer"), r = await submitAssistantAnswer(c.ownerId, c.brandId, a.task_id, a.answer, c.name, a.sources); return { accepted: r.step, ...(await nextForAssistant(c.ownerId, c.brandId, r.campaignId)), previewUrl: `${app}/autopilot/${r.campaignId}` }; } }),
  write_again: tool({ scope: "write", mutates: true, title: "Write content yourself: change a piece", description: "The owner wants a finished piece changed and you write the new version. The present version is kept and can be restored. Returns the writing task. Nothing is published.",
    args: z.object({ itemId: z.string().min(1), change: z.string().trim().min(4).max(500), idempotency_key: idem }), schema: { type: "object", required: ["itemId", "change", "idempotency_key"], properties: { itemId: { type: "string", description: "item_id from write_next, or itemId from status." }, change: S.str("What the owner wants changed.", 500), idempotency_key: S.key } },
    run: async (c, a, app) => { const { nextForAssistant } = await import("./assistant-writer"), item = await myItem(c, a.itemId), r = await rewriteItem(c.ownerId, item.id, a.change, { name: c.name }); return { keptVersion: r.version, ...(await nextForAssistant(c.ownerId, c.brandId, item.campaignId)), previewUrl: `${app}/autopilot/${item.campaignId}` }; } }),
  versions: tool({ scope: "preview", mutates: false, title: "List a piece's versions", description: "Every version of one piece that is on file, oldest first, with its words. The last one is the version in use.",
    args: z.object({ itemId: z.string().min(1) }), schema: { type: "object", required: ["itemId"], properties: { itemId: { type: "string" } } },
    run: async (c, a) => { const item = await myItem(c, a.itemId); return itemVersions(c.ownerId, item.id); } }),
  restore: tool({ scope: "generate", mutates: true, title: "Restore an earlier version of a piece", description: "Brings an earlier version of a piece back. The version in use is kept first, so a restore can itself be undone. No model writes; the stored words are checked and, for a video, produced again.",
    args: z.object({ itemId: z.string().min(1), version: z.number().int().min(1).max(500), idempotency_key: idem }), schema: { type: "object", required: ["itemId", "version", "idempotency_key"], properties: { itemId: { type: "string" }, version: { type: "integer", minimum: 1 }, idempotency_key: S.key } },
    run: async (c, a, app) => { const item = await myItem(c, a.itemId), r = await restoreItemVersion(c.ownerId, item.id, a.version); return { itemId: r.id, presentVersionKeptAs: r.keptAs, previewUrl: `${app}/autopilot/${item.campaignId}` }; } }),
  status: tool({ scope: "preview", mutates: false, title: "Read a campaign", description: "Where a campaign stands: every piece with its state, the checks it failed, its educational review, whether it needs a person because it speaks about the law, its preview link, and its schedule if it has one.",
    args: z.object({ campaignId: z.string().min(5).max(40) }), schema: { type: "object", required: ["campaignId"], properties: { campaignId: S.str("The id returned by create_content.", 40) } },
    run: async (c, a, app) => {
      const camp = await getCampaign(c.ownerId, a.campaignId); if (camp.brandId !== c.brandId) throw new AppError("Campaign not found in this workspace.", 404, "not_found");
      return { campaignId: camp.id, status: camp.status, error: camp.error, previewUrl: `${app}/autopilot/${camp.id}`, pieces: camp.items.map((i) => { const qc = i.qc as Qc; return { itemId: i.id, number: i.index + 1, platform: i.platform, kind: FORMATS[i.format as FormatId]?.label ?? i.format, language: i.language, status: i.status, heldBecause: i.status === "held" ? (i.error ?? (qc?.checks ?? []).filter((k) => k.ok === false && k.level === "critical").map((k) => `${k.name}: ${k.detail}`).join(" ").slice(0, 600)) : null, educationalReview: qc?.education ? { score: qc.education.score, needs: qc.education.threshold, passed: qc.education.passed, refused: qc.education.mandatory } : null, needsPersonForLaw: Boolean(qc?.legal?.needed), files: i.mediaIds.length, scheduledFor: i.scheduledFor?.toISOString() ?? null }; }) };
    } }),
  approve: tool({ scope: "approve", mutates: true, title: "Approve a finished piece", description: "Approves one piece that passed every check, on the owner's behalf. Refused for a piece that speaks about the law (a person approves those in the app), for a piece quality control held back, and for unfinished pieces. Approval publishes nothing.",
    args: z.object({ itemId: z.string().min(5).max(40), idempotency_key: idem }), schema: { type: "object", required: ["itemId", "idempotency_key"], properties: { itemId: S.str("A piece's itemId from the status tool.", 40), idempotency_key: S.key } },
    run: async (c, a, app) => {
      const item = await myItem(c, a.itemId), qc = item.qc as Qc;
      if (qc?.legal?.needed) throw refuse(`This piece speaks about the law. A person must read and approve it in the app: ${app}/autopilot/${item.campaignId}`, "needs_person", 403);
      const done = await decideItem(c.ownerId, item.id, { decision: "approve", timezone: "Europe/Rome" });
      return { itemId: done.id, status: done.status, note: "Approved. Nothing is scheduled or published until a schedule or publish call." };
    } }),
  schedule: tool({ scope: "schedule", mutates: true, title: "Schedule an approved piece", description: "Gives an approved piece a time on one connected account. With a rehearsal key (the default) every check is made and nothing is scheduled; the answer says what would happen.",
    args: z.object({ itemId: z.string().min(5).max(40), accountId: z.string().min(5).max(40), at: z.string().datetime(), idempotency_key: idem }), schema: { type: "object", required: ["itemId", "accountId", "at", "idempotency_key"], properties: { itemId: S.str("The piece.", 40), accountId: S.str("An account id from the accounts tool.", 40), at: S.str("When, as an ISO 8601 time with its offset.", 40), idempotency_key: S.key } },
    run: (c, a, app) => send(c, a, new Date(a.at), app, "schedule") }),
  publish: tool({ scope: "publish", mutates: true, title: "Publish an approved piece now", description: "Sends an approved piece to one connected account through the app's queue, two minutes from now. With a rehearsal key (the default) nothing is sent; the answer says what would happen.",
    args: z.object({ itemId: z.string().min(5).max(40), accountId: z.string().min(5).max(40), idempotency_key: idem }), schema: { type: "object", required: ["itemId", "accountId", "idempotency_key"], properties: { itemId: S.str("The piece.", 40), accountId: S.str("An account id from the accounts tool.", 40), idempotency_key: S.key } },
    run: (c, a, app) => send(c, a, new Date(Date.now() + 120_000), app, "publish") }),
  cancel: tool({ scope: "cancel", mutates: true, title: "Stop a campaign or withdraw a scheduled piece", description: "Give a campaignId to stop a campaign that is still working, or an itemId to withdraw a piece that is scheduled and not yet published. A piece already published cannot be withdrawn here.",
    args: z.object({ campaignId: z.string().min(5).max(40).optional(), itemId: z.string().min(5).max(40).optional(), idempotency_key: idem }).refine((x) => Boolean(x.campaignId) !== Boolean(x.itemId), { message: "Give either a campaignId or an itemId." }), schema: { type: "object", required: ["idempotency_key"], properties: { campaignId: S.str("A campaign to stop.", 40), itemId: S.str("A scheduled piece to withdraw.", 40), idempotency_key: S.key } },
    run: async (c, a) => {
      if (a.campaignId) { const camp = await getCampaign(c.ownerId, a.campaignId); if (camp.brandId !== c.brandId) throw new AppError("Campaign not found in this workspace.", 404, "not_found"); return { campaignId: camp.id, ...(await cancelCampaign(c.ownerId, camp.id, "Stopped through an assistant key.")) }; }
      const item = await myItem(c, a.itemId!);
      if (item.status !== "scheduled" || !item.postId) throw refuse("This piece is not scheduled.", "item_state");
      const { cancelPost } = await import("./posts"); await cancelPost(c.ownerId, item.postId);
      await prisma.campaignItem.update({ where: { id: item.id }, data: { status: "approved", scheduledFor: null } });
      return { itemId: item.id, status: "approved", withdrawn: true };
    } }),
  analytics: tool({ scope: "analytics", mutates: false, title: "Read publication status and metrics", description: "For each piece of a campaign that was scheduled: whether each network confirmed it with its own id, the link when the network gave one, the error when it failed, and the metrics the app has verified. A metric the app has not received is null, never zero.",
    args: z.object({ campaignId: z.string().min(5).max(40) }), schema: { type: "object", required: ["campaignId"], properties: { campaignId: S.str("The campaign.", 40) } },
    run: async (c, a) => {
      const camp = await getCampaign(c.ownerId, a.campaignId); if (camp.brandId !== c.brandId) throw new AppError("Campaign not found in this workspace.", 404, "not_found");
      const posts = await prisma.post.findMany({ where: { id: { in: camp.items.flatMap((i) => (i.postId ? [i.postId] : [])) }, brandId: c.brandId }, include: { targets: { include: { socialAccount: { select: { provider: true, displayName: true } } } } } });
      return { campaignId: camp.id, pieces: camp.items.filter((i) => i.postId).map((i) => { const p = posts.find((x) => x.id === i.postId); return { itemId: i.id, number: i.index + 1, scheduledFor: i.scheduledFor?.toISOString() ?? null, networks: (p?.targets ?? []).map((t) => ({ network: t.socialAccount.provider, account: t.socialAccount.displayName, status: t.status, confirmedByNetwork: Boolean(t.remotePostId), link: t.remoteUrl ?? null, publishedAt: t.publishedAt?.toISOString() ?? null, error: t.errorCategory ?? null })), metrics: null }; }), note: "Metrics are null until the network's own figures have been collected for a piece." };
    } }),
};

const hashOf = (tool: string, args: unknown) => { const { idempotency_key: _k, ...rest } = (args ?? {}) as Record<string, unknown>; return sha(`${tool}\n${JSON.stringify(rest, Object.keys(rest).sort())}`); };
/** A key that calls too fast is told to wait. Counted in the database, like sign-in attempts, never in server memory. */
export async function assertApiRate(c: ApiContext, perMinute = 60) {
  if (await prisma.apiCall.count({ where: { tokenId: c.tokenId, createdAt: { gte: new Date(Date.now() - 60_000) } } }) >= perMinute) throw new AppError("Too many calls with this key in a minute. Wait and try again.", 429, "rate_limited");
}
/** One call. Records it, and returns the first answer again when the same idempotency key comes back. */
export async function callApiTool(c: ApiContext, name: string, rawArgs: unknown, app: string): Promise<{ ok: boolean; result: Record<string, unknown> }> {
  const t = API_TOOLS[name]; if (!t) throw new AppError(`There is no tool called "${name}".`, 404, "tool_unknown");
  const rec = (status: string, result: Record<string, unknown>, key: string | null, hash: string) => prisma.apiCall.create({ data: { tokenId: c.tokenId, brandId: c.brandId, tool: name, idempotencyKey: key, requestHash: hash, status, rehearsal: !c.live, result: J(result) } });
  const hash = hashOf(name, rawArgs);
  if (!c.scopes.includes(t.scope)) { const result = { error: `This key may not ${API_SCOPES[t.scope].toLowerCase()}. The owner chooses a key's permissions in the app.`, code: "scope_missing", needs: t.scope }; await rec("refused", result, null, hash); await audit({ actorUserId: c.ownerId, brandId: c.brandId, action: `api.${name}`, outcome: "denied", targetType: "ApiToken", targetId: c.tokenId, details: { needs: t.scope } }); return { ok: false, result }; }
  const parsed = t.args.safeParse(rawArgs ?? {});
  if (!parsed.success) return { ok: false, result: { error: parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".") || "arguments"}: ${i.message}`).join("; "), code: "bad_arguments" } };
  const key = t.mutates ? (parsed.data as { idempotency_key: string }).idempotency_key : null;
  if (key) {
    const before = await prisma.apiCall.findUnique({ where: { tokenId_idempotencyKey: { tokenId: c.tokenId, idempotencyKey: key } } });
    if (before) return before.requestHash === hash ? { ok: before.status === "ok", result: { ...(before.result as Record<string, unknown>), repeated: true } } : { ok: false, result: { error: "This idempotency key was already used for a different request. Use a new key for a new request.", code: "idempotency_conflict" } };
  }
  let ok = true, result: Record<string, unknown>;
  try { result = await t.run(c, parsed.data, app); }
  catch (e) { if (!(e instanceof AppError)) throw e; ok = false; result = { error: e.message, code: e.code }; }
  try { await rec(ok ? "ok" : "refused", result, key, hash); }
  catch (e) { if ((e as { code?: string }).code !== "P2002") throw e; }   // the same key arrived twice at once: the first one stands
  await audit({ actorUserId: c.ownerId, brandId: c.brandId, action: `api.${name}`, outcome: ok ? "ok" : "denied", targetType: "ApiToken", targetId: c.tokenId, details: { rehearsal: !c.live, ...(key ? { key } : {}) } });
  return { ok, result };
}

// ---------- Model Context Protocol (JSON-RPC over HTTP, no session) ----------
export const MCP_PROTOCOL = "2025-06-18";
type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: { name?: string; arguments?: unknown; protocolVersion?: string } };
/** Answers one JSON-RPC message. Returns null for a notification, which gets no answer. */
export async function mcpAnswer(c: ApiContext, msg: Rpc, app: string): Promise<object | null> {
  const id = msg.id ?? null, reply = (result: object) => ({ jsonrpc: "2.0", id, result }), fail = (code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
  if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(-32600, "Not a JSON-RPC 2.0 request.");
  if (msg.method.startsWith("notifications/")) return null;
  if (msg.method === "initialize") return reply({ protocolVersion: MCP_PROTOCOL, capabilities: { tools: { listChanged: false } }, serverInfo: { name: "igerald", title: "iGerald Social Media Manager", version: "0.10.0" }, instructions: `This key works in one workspace and ${c.live ? "is LIVE: schedule and publish really send" : "is in rehearsal: schedule and publish send nothing and say what would happen"}. ${c.scopes.includes("write") ? "When the owner asks for content, write it yourself: write_start, then write_submit for each task until none is left. When the owner asks what performs well: discover_all_platforms; for networks that return nothing, search the public web yourself and hand the real links in with save_findings; have the best YouTube video watched with analyse_reference; then generate_platform_editions writes a separate version for each connected account and puts them in the Approval Centre. Use create_content only when the owner wants the app's own model to write. " : ""}Create content with create_content, follow it with status, and show the owner the preview links. Pieces that speak about the law are approved by a person in the app, never through this key. Repeat a request with the same idempotency_key when you retry it.` });
  if (msg.method === "ping") return reply({});
  if (msg.method === "tools/list") return reply({ tools: Object.entries(API_TOOLS).filter(([, t]) => c.scopes.includes(t.scope)).map(([name, t]) => ({ name, title: t.title, description: t.description, inputSchema: t.schema, annotations: { readOnlyHint: !t.mutates, destructiveHint: name === "cancel", idempotentHint: true, openWorldHint: name === "schedule" || name === "publish" } })) });
  if (msg.method === "tools/call") {
    const name = String(msg.params?.name ?? ""); if (!API_TOOLS[name]) return fail(-32602, `Unknown tool: ${name}`);
    const r = await callApiTool(c, name, msg.params?.arguments ?? {}, app);
    return reply({ content: [{ type: "text", text: JSON.stringify(r.result) }], structuredContent: r.result, isError: !r.ok });
  }
  return fail(-32601, `Method not found: ${msg.method}`);
}
