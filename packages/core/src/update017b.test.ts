/**
 * Update 017 (trends, watching, separate destinations). Stand-ins answer for Google and TikTok: this proves our side, not that a provider accepts it.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
process.env.PUBLIC_APP_URL = "https://app.test";
const { prisma } = await import("@sm/db");
const g = await import("./gemini"), w = await import("./watch"), t = await import("./tiktok-social"), ts = await import("./trendsearch"), man = await import("./manual"), camp = await import("./campaign"), rt = await import("./routing"), vi2 = await import("./viral"), st = await import("./settings"), acc = await import("./access"), sc = await import("./source-check"), tech = await import("./technical");
const { AppError } = await import("./connections");
const dbOk = await prisma.$queryRaw`select 1`.then(() => true).catch(() => false), run = Date.now().toString(36);
const answer = { observed: { language: "English", subject: "Running a model on your own computer", hook: "Pulls the network cable and asks a question", hookSeconds: 6, explanation: "Why local, then installing, then a question", scenes: [{ from: "0:00", to: "0:06", what: "cable", visual: "close-up" }, { from: "9:00", to: "9:30", what: "after the end", visual: "?" }], demonstrations: ["asks offline"], software: ["Ollama"], rhythm: "cut every 4 s", claims: ["The creator says it needs 8 GB"], ending: "Recap", callToAction: "Subscribe" }, inferred: { difficulty: "beginner", audience: "newcomers", whyItWorks: ["proof first"], weaknesses: ["no memory explanation"], improvements: ["explain memory"] } };
const json = (d: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", ...headers } });

describe("Update 017: rules", () => {
  it("proposes the newest plain Flash model and never a preview", () => expect(g.pickFlash(["gemini-2.5-flash", "gemini-10.1-flash", "gemini-9.9-pro", "gemini-3.8-flash-preview", "gemini-10.1-flash-lite", "gemini-3.8-flash"])).toEqual(["gemini-10.1-flash", "gemini-3.8-flash", "gemini-2.5-flash", "gemini-10.1-flash-lite"]));
  it("says which free limit was reached", () => { expect(g.geminiError(429, { error: { message: "x", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }).message).toMatch(/for today/); expect(g.geminiError(429, { error: { message: "retry in 12s" } }).message).toMatch(/moment/); });
  it("drops scenes that lie after the end of the video and refuses an unreadable answer", () => { expect(w.readWatched(JSON.stringify(answer), 60).observed.scenes).toHaveLength(1); expect(() => w.readWatched("I could not", 60)).toThrow(/could not be read/); expect(() => w.readWatched(JSON.stringify({ ...answer, observed: { ...answer.observed, scenes: [answer.observed.scenes[1]] } }), 60)).toThrow(/do not fit/); });
  it("watches only YouTube addresses and says why for the others", () => { expect(w.cannotWatch({ platform: "youtube", externalId: "abc12345678" })).toBeNull(); expect(w.cannotWatch({ platform: "tiktok", externalId: "1" })).toMatch(/TikTok/); });
  it("marks the creator's claims as not verified for the writer", () => { const n = w.watchedNotes({ ...w.readWatched(JSON.stringify(answer), 60), how: "youtube_url", model: "m", at: "2026-12-27T00:00:00Z", watchedSeconds: 60, totalSeconds: 60, inputTokens: 1, outputTokens: 1 }); expect(n).toMatch(/NOT verified/); expect(n).toMatch(/Copy no sentence/); });
  it("keeps company and personal LinkedIn apart in both directions", () => {
    const page = { provider: "linkedin", accountType: "organization", displayName: "Page" }, me = { provider: "linkedin", accountType: "personal", displayName: "Me" }, old = { provider: "linkedin", accountType: null, displayName: "Old" };
    expect(camp.destinationRefused({ brief: { destination: "company" } }, me)).toMatch(/company page/); expect(camp.destinationRefused({ brief: { destination: "company" } }, old)).toBeTruthy(); expect(camp.destinationRefused({ brief: { destination: "personal" } }, page)).toMatch(/personal profile/);
    expect(camp.destinationRefused({ brief: { destination: "company" } }, page)).toBeNull(); expect(camp.destinationRefused({ brief: {} }, me)).toBeNull();
  });
  it("lets free models answer with a zero limit, and no paid one", () => { const s = { routes: {}, providers: [], maxSpendUsd: 0 }; expect(rt.allowed({ provider: "openrouter", model: "a/b:free" }, s, null, null, 0, false)).toBeNull(); expect(rt.allowed({ provider: "openrouter", model: "a/b" }, s, null, null, 0, false)).toMatch(/\$0/); expect(rt.allowed({ provider: "anthropic", model: "x:free" }, s, null, null, 0, false)).toMatch(/\$0/); });
  it("waits out a minute's limit once, never the day's", async () => { const waits: number[] = []; let n = 0; const wait = async (ms: number) => { waits.push(ms); }; expect(await rt.patient(async () => { if (!n++) throw new AppError("limit, retry in 12s", 429); return "ok"; }, wait)).toBe("ok"); expect(waits).toEqual([15_000]); await expect(rt.patient(async () => { throw new AppError("used up for today", 429); }, wait)).rejects.toThrow(); expect(waits).toHaveLength(1); });
  it("accepts LinkedIn and Reddit posts as links, and look-alikes not", () => { expect(vi2.parseVideoUrl("https://it.linkedin.com/posts/someone_ai-activity-7540748052148482048-AbCd?utm=1")).toMatchObject({ platform: "linkedin", externalId: "7540748052148482048" }); expect(vi2.parseVideoUrl("https://old.reddit.com/r/LocalLLaMA/comments/abc123/title/").platform).toBe("reddit"); for (const u of ["https://linkedin.com.evil.com/posts/x", "https://evillinkedin.com/posts/x", "https://www.linkedin.com/in/someone"]) expect(() => vi2.parseVideoUrl(u)).toThrow(); });
  it("leaves out popular videos that are not about the subject", () => {
    const v = (title: string, description = "", tags: string[] = []) => ({ title, channelTitle: "c", description, tags });
    expect(vi2.aboutSubject("Qwen", v("Billy Idol and Gwen Stefani perform"))).toBe(false); expect(vi2.aboutSubject("Qwen", v("My Mac Mini replaced my subscription", "", ["qwen 4"]))).toBe(true);
    expect(vi2.aboutSubject("3D configurators", v("A cabinet configurator in 3D"))).toBe(true); expect(vi2.aboutSubject("Hermes Agent", v("Agent 007 trailer"))).toBe(true); expect(vi2.aboutSubject("business automation tools", v("Aloo paratha"))).toBe(false);
  });
  it("reads figures the way they are written and finds them on a page", async () => {
    expect([sc.figure("64,000"), sc.figure("64.000"), sc.figure("4,096"), sc.figure("0,5"), sc.figure("0.5")]).toEqual(["64000", "64000", "4096", "0.5", "0.5"]);
    expect(sc.drawnFigures({ scenes: [{ data: { rows: [{ value: 64000 }, { value: 4096 }] } }, { data: { title: "x" } }] })).toEqual(["64000", "4096"]);
    const ac = await import("./access");
    expect([...sc.figuresIn("takes 4k–8k tokens, 1.5k more, 5 km, 64,000")]).toEqual(expect.arrayContaining(["4000", "8000", "1500", "64000"])); expect(sc.figuresIn("5 km").has("5000")).toBe(false);
    expect(ac.listFromText('[{"title":"a"}]')).toEqual([{ title: "a" }]); expect(ac.listFromText("nonsense")).toBe("nonsense");
    const piece = { mode: "published", hook: { say: "Why?" }, scenes: [{ beat: "tech_bars", say: "s", data: { title: "t", unit: "tokens", rows: [{ label: "a", value: 64000 }, { label: "b", value: 9999 }], source: "Hermes Agent documentation", evidence: "published" } }], close: { heading: "h", say: "s", limit: "l" }, outro: "o", next: "", caption: "c", title: "t", hashtags: [] } as never;
    const by = (found?: string[]) => Object.fromEntries(tech.technicalChecks(piece, { measured: "", sources: [{ title: "Hermes Agent documentation", url: "https://hermesagent.com/docs", ...(found ? { found } : {}) }] }).map((k) => [k.name, k.ok]));
    expect(by(["64000"])["Figures found at the source"]).toBe(false); expect(by(["64000", "9999"])["Figures found at the source"]).toBe(true); expect(by()["Figures found at the source"]).toBeUndefined();
  });
  it("reads TikTok answers without filling anything in, and fits only arguments a tool has", () => {
    const r = t.readTikTok({ code: 0, data: { list: [{ keyword: "ai agent", rank: 2 }], videos: [{ share_url: "https://www.tiktok.com/@a/video/7698856276402425096", caption: "Local AI", video_views: "1200" }] } });
    expect(r.words[0]).toEqual({ word: "ai agent", note: "rank 2" }); expect(r.videos[0]).toMatchObject({ views: 1200, likes: null, author: null });
    expect(t.fitArgs({ name: "x", inputSchema: { properties: { keyword: { type: "string" }, country_code: { type: "string", enum: ["US", "IT"] } }, required: ["keyword"] } }, { query: "ai", country: "IT", days: 7 })).toEqual({ keyword: "ai", country_code: "IT" });
    expect(t.fitArgs({ name: "x", inputSchema: { properties: { advertiser_id: { type: "string" } }, required: ["advertiser_id"] } }, { query: "ai", country: "IT", days: 7 })).toBeNull();
    expect(t.rpcBody('event: message\ndata: {"result":{"a":1}}\n\n')).toEqual({ result: { a: 1 } });
    for (const n of t.TIKTOK_READ) expect(n).not.toMatch(/publish|create|delete|update|like/);
  });
});

describe.skipIf(!dbOk)("Update 017: with the database", () => {
  let owner = "", other = "", brand = "", me = "", page = ""; const kept: Record<string, unknown> = {};
  beforeAll(async () => {
    for (const k of ["ai.key.gemini", "viral.youtubeKey", "youtube.apiKey"]) kept[k] = await st.getSecretSetting(k); kept.g = await st.getSetting("ai.gemini"); kept.c = await st.getSetting("tiktok.client");
    owner = (await prisma.user.create({ data: { email: `u17b-${run}@test.local`, passwordHash: "x" } })).id; other = (await prisma.user.create({ data: { email: `u17bo-${run}@test.local`, passwordHash: "x" } })).id;
    brand = (await prisma.brand.create({ data: { ownerId: owner, name: "U17b", slug: `u17b-${run}` } })).id;
    const a = (accountType: string, n: string) => prisma.socialAccount.create({ data: { brandId: brand, provider: "linkedin", externalAccountId: `${n}-${run}`, accountType, displayName: n, status: "connected" } }); me = (await a("personal", "Me")).id; page = (await a("organization", "Page")).id;
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => {
    for (const k of ["ai.key.gemini", "viral.youtubeKey", "youtube.apiKey"]) await st.setSecretSetting(k, kept[k] as string | null); await st.setSetting("ai.gemini", kept.g ?? { model: "", noBilling: false }); if (kept.c) await st.setSetting("tiktok.client", kept.c); else await prisma.systemSetting.deleteMany({ where: { key: "tiktok.client" } });
    await prisma.systemSetting.deleteMany({ where: { key: { in: [`tiktok.social.${brand}`, `tiktok.tools.${brand}`] } } }); await prisma.job.deleteMany({ where: { brandId: brand } }); await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } });
  });
  const google = (reply: () => Response) => vi.stubGlobal("fetch", vi.fn(async (u: string, i?: RequestInit) => { expect(String(u)).not.toContain("SECRETKEY"); if (String(u).includes("/models?")) return json({ models: [{ name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] }] }); expect((i!.headers as Record<string, string>)["x-goog-api-key"]).toBe("SECRETKEY"); return reply(); }));
  const said = (text: string) => json({ candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 100 } });

  it("uses no Gemini key before the owner confirmed that it is free", async () => {
    google(() => said("ready")); await expect(g.saveGeminiKey(owner, { key: "SECRETKEY", noBilling: false })).rejects.toThrow(/no billing/);
    expect(await g.saveGeminiKey(owner, { key: "SECRETKEY", noBilling: true })).toMatchObject({ model: "gemini-3.8-flash" }); expect(JSON.stringify(await prisma.systemSetting.findUnique({ where: { key: "ai.key.gemini" } }))).not.toContain("SECRETKEY");
    expect((await rt.routeFor("writing", { routes: {}, providers: [], maxSpendUsd: 0 }, brand)).provider).toBe("gemini");
  });
  it("stores what was watched, and stays 'metadata only' with the reason when it was not", async () => {
    const r = await vi2.addReference(owner, { brandId: brand, url: "https://www.youtube.com/watch?v=abc12345678", title: "T", rights: "reference_only" });
    expect(man.referenceBasis(r).basis).toBe("metadata"); await expect(w.watchReference(other, r.id)).rejects.toThrow(/not found/);
    google(() => json({ error: { message: "The video is private" } }, 400)); await w.watchReference(owner, r.id); await w.watchJob(r.id);
    let x = await prisma.videoReference.findUniqueOrThrow({ where: { id: r.id } }); expect(x).toMatchObject({ status: "failed" }); expect(x.error).toMatch(/private/); expect(man.referenceBasis(x).basis).toBe("metadata");
    google(() => said(JSON.stringify(answer))); await w.watchReference(owner, r.id); await w.watchJob(r.id); x = await prisma.videoReference.findUniqueOrThrow({ where: { id: r.id } });
    expect(x.status).toBe("analysed"); expect(man.referenceBasis(x).basis).toBe("watched"); expect(await prisma.aiUsage.findFirst({ where: { ref: r.id } })).toMatchObject({ costUsd: 0, inputTokens: 900, role: "video_understanding" });
  });
  it("answers for every network separately and never shows one network's results for another", async () => {
    await st.setSecretSetting("viral.youtubeKey", null); await st.setSecretSetting("youtube.apiKey", null); vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    const r = await ts.searchTrends(owner, { brandId: brand, query: "local AI" }); expect(Object.fromEntries(r.answers.map((a) => [a.platform, a.state]))).toEqual({ youtube: process.env.YOUTUBE_API_KEY ? "WORKING" : "REQUIRES CREDENTIALS", tiktok: "REQUIRES CREDENTIALS", instagram: "REQUIRES PLATFORM APPROVAL", linkedin: "NOT SUPPORTED", reddit: "REQUIRES PLATFORM APPROVAL" });
    expect(r.answers.every((a) => a.hits.every((h) => h.platform === a.platform || h.platform === "hackernews"))).toBe(true); await expect(ts.searchTrends(other, { brandId: brand, query: "local AI" })).rejects.toThrow(/not found/);
    const f = await ts.saveFinding(owner, brand, { url: "https://www.linkedin.com/posts/x_local-ai-activity-7540748052148482048-a", title: "Local AI in a small firm", likes: 40 }, "ChatGPT"); expect(f.metricsSource).toMatch(/reported by ChatGPT, not checked/); expect(vi2.scoreOf({ views: 5000 }, f.metricsSource).value).toBeNull();
  });
  it("writes a separate piece for each LinkedIn destination and refuses the wrong account", async () => {
    const x = await man.generateFromReference(owner, { brandId: brand, how: "Private AI", languages: ["en"], outputs: ["linkedin_post", "linkedin_company_post"], writer: "assistant", choices: { depth: "beginner" } }), c = await prisma.campaign.findUniqueOrThrow({ where: { id: x.campaignId } }), cfg = c.config as { autopilot: { slots: Array<{ destination?: string }> }; notes?: string };
    expect(cfg.autopilot.slots.map((s) => s.destination)).toEqual(["personal", "company"]); expect(cfg.notes).toMatch(/complete beginner/);
    const item = await prisma.campaignItem.create({ data: { campaignId: c.id, brandId: brand, index: 9, platform: "linkedin", format: "text_post", status: "ready", brief: { subject: "S", destination: "company" }, content: { hook: "H", body: "B".repeat(80), cta: "", hashtags: [] } } });
    const at = new Date(Date.now() + 86_400_000).toISOString(); await expect(camp.decideItem(owner, item.id, { decision: "approve", accountId: me, scheduledAt: at, timezone: "Europe/Rome" } as never)).rejects.toThrow(/company page/);
    const reh = await man.rehearsePublish(owner, { brandId: brand, rows: [{ itemId: item.id, accountId: me }, { itemId: item.id, accountId: page }] }); expect(reh.rows[0]!.wouldSend).toBe(false); expect(reh.rows[0]!.why).toMatch(/company page/); expect(reh.sent).toBe(0);
    await prisma.campaign.update({ where: { id: c.id }, data: { status: "stopped" } });
  });
  it("signs in to TikTok with PKCE, for the person who started it, once, asking for no posting right", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string, i?: RequestInit) => { const s = String(u); if (s.endsWith("/register")) return json({ client_id: "cid" }, 201); if (s.endsWith("/token")) return json({ access_token: "AT", refresh_token: "refresh-secret-value", expires_in: 3600 }); const m = JSON.parse(String(i!.body)).method; return m === "tools/list" ? json({ result: { tools: [{ name: "discovery_search" }] } }) : json({ result: {} }); }));
    await expect(t.startTikTok(other, brand)).rejects.toThrow(/not found/); const u = new URL((await t.startTikTok(owner, brand)).redirectUrl), state = u.searchParams.get("state")!; expect(u.searchParams.get("scope")).not.toMatch(/publish|upload|manage/); expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    await expect(t.completeTikTok({ state, code: "c" }, other)).rejects.toThrow(/person who started/); expect(await t.completeTikTok({ state, code: "c" }, owner)).toEqual({ brandId: brand, tools: 1 }); await expect(t.completeTikTok({ state, code: "c" }, owner)).rejects.toThrow(/already used/);
    expect(JSON.stringify(await prisma.systemSetting.findUnique({ where: { key: `tiktok.social.${brand}` } }))).not.toContain("refresh-secret-value"); await expect(t.tiktokCall(brand, "account_user_post_publish" as never, {})).rejects.toThrow(/not used/);
  });
  it("offers the new tools to a connected assistant and lists pages apart from profiles", async () => {
    const c = { name: "ChatGPT", tokenId: "x", ownerId: owner, brandId: brand, scopes: ["preview", "research", "generate", "write", "analytics"], live: false, spendLimitUsd: 0 } as never;
    for (const n of ["discover_youtube", "discover_instagram", "discover_tiktok", "discover_linkedin", "discover_reddit", "discover_all_platforms", "save_findings", "analyse_reference", "reference_details", "list_company_pages", "list_personal_profiles", "generate_platform_editions", "prepare_multiplatform_campaign", "get_account_performance", "capabilities"]) expect(acc.API_TOOLS[n], n).toBeTruthy();
    expect(((await acc.API_TOOLS.list_company_pages!.run(c, {}, "")) as { pages: Array<{ name: string }> }).pages.map((p) => p.name)).toEqual(["Page"]); expect(((await acc.API_TOOLS.list_personal_profiles!.run(c, {}, "")) as { profiles: Array<{ name: string }> }).profiles.map((p) => p.name)).toEqual(["Me"]);
  });
});
