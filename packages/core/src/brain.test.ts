/** Content brain: parsing, slots, the research job (stubbed AI and YouTube), approval and the TikTok folders. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";

process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.AUTH_SECRET ??= randomBytes(32).toString("base64");

const { prisma } = await import("@sm/db");
const brain = await import("./brain.js");
const { setSecretSetting, setSetting, getSetting, getSecretSetting } = await import("./settings.js");

let dbOk = false;
try { await prisma.$queryRaw`SELECT 1`; dbOk = true; } catch { dbOk = false; }
const run = Date.now().toString(36);

const answer = {
  patterns: { hooks: ["Start with the result"], structure: ["problem → 3 steps → result"], length: "20–30 s", captions: ["one question at the end"], hashtags: ["#ai"], postingTimes: ["weekday evenings"], avoid: ["long intros"] },
  ideas: [
    { title: "3 AI tools that save 5 hours", hook: "Stop doing this by hand", script: "…", scenes: [{ seconds: 3, visual: "animated clock", onScreenText: "5 hours", voiceover: "Stop doing this by hand" }], caption: "Which one will you try?", hashtags: ["ai", "#productivity", "#ai"], platforms: ["linkedin", "tiktok", "youtube"], bestTimes: [{ platform: "tiktok", weekday: 3, time: "18:30" }, { platform: "linkedin", weekday: 2, time: "08:15" }], why: "short list formats lead the views", inspiredBy: ["https://example.com/a", "not a url"] },
    { title: "Before and after", platforms: ["instagram"], bestTimes: [{ platform: "instagram", weekday: 5, time: "12:00" }] },
  ],
};

describe("brain helpers", () => {
  it("reads the model's JSON with or without a code fence, and refuses prose", () => {
    expect(brain.parseBrainOutput("Here you go:\n```json\n" + JSON.stringify(answer) + "\n```").ideas).toHaveLength(2);
    expect(brain.parseBrainOutput("blah " + JSON.stringify(answer) + " thanks").patterns.hooks[0]).toBe("Start with the result");
    expect(() => brain.parseBrainOutput("I could not find anything.")).toThrow(/expected format/);
  });
  it("reads an answer with prose and braces around it, fixes small slips and keeps the good ideas", () => {
    const messy = {
      patterns: { hooks: ["x".repeat(500)], length: 25 },
      ideas: [
        { title: "Good one", caption: "c".repeat(3000), hashtags: "#ai", bestTimes: [{ platform: "tiktok", weekday: "Friday", time: "6:30 PM" }, { platform: "linkedin", weekday: 9, time: "noon" }], scenes: [{ seconds: 200, visual: "spin" }, "logo end card"] },
        { hook: "no title here" },
        { title: "Second", bestTimes: [{ platform: "instagram", weekday: 0, time: "18.05" }] },
      ],
    };
    const text = "Let me search for {trends} first.\nI found useful sources.\n" + JSON.stringify(messy) + "\nHope this helps {really}.";
    const out = brain.parseBrainOutput(text);
    expect(out.ideas.map((i) => i.title)).toEqual(["Good one", "Second"]);
    expect(out.dropped).toBe(1);
    expect(out.ideas[0]!.caption).toHaveLength(2200);
    expect(out.ideas[0]!.hashtags).toEqual(["#ai"]);
    expect(out.ideas[0]!.bestTimes).toHaveLength(1); // "noon" is not a time: that entry is dropped, the idea kept
    expect(out.ideas[0]!.bestTimes[0]).toEqual({ platform: "tiktok", weekday: 5, time: "18:30" });
    expect(out.ideas[0]!.scenes[0]!.seconds).toBe(120);
    expect(out.ideas[0]!.scenes[1]!.visual).toBe("logo end card");
    expect(out.ideas[1]!.bestTimes[0]).toEqual({ platform: "instagram", weekday: 7, time: "18:05" });
    expect(out.patterns.hooks[0]).toHaveLength(300);
    expect(out.patterns.length).toBe("25");
  });
  it("still refuses an answer that was cut off before the JSON closed", () => {
    expect(() => brain.parseBrainOutput(JSON.stringify(answer).slice(0, 300))).toThrow(/expected format/);
  });
  it("places a weekday and time in the workspace's zone, across daylight saving", () => {
    const from = new Date("2026-12-18T10:00:00Z"); // Friday
    expect(brain.nextLocalSlot(1, "09:00", "Europe/Rome", from).toISOString()).toBe("2026-12-21T08:00:00.000Z"); // Monday 09:00 CET
    expect(brain.nextLocalSlot(5, "10:00", "Europe/Rome", from).toISOString()).toBe("2026-12-25T09:00:00.000Z"); // today 11:00 local passed → next Friday
    expect(brain.nextLocalSlot(1, "09:00", "Europe/Rome", new Date("2027-03-25T10:00:00Z")).toISOString()).toBe("2027-03-29T07:00:00.000Z"); // after the switch to CEST
  });
  it("gives one key per ISO week", () => {
    expect(brain.isoWeekKey(new Date("2026-12-18T00:00:00Z"))).toBe("2026-W51");
    expect(brain.isoWeekKey(new Date("2027-01-01T00:00:00Z"))).toBe("2026-W53");
  });
});

describe.skipIf(!dbOk)("research and approval", () => {
  let userId = "";
  let other = "";
  let brandId = "";
  const saved: Record<string, unknown> = {};
  beforeAll(async () => {
    for (const k of ["ai.provider", "ai.model", "ai.baseUrl"]) saved[k] = await getSetting(k);
    saved["ai.apiKey"] = await getSecretSetting("ai.apiKey");
    saved["youtube.apiKey"] = await getSecretSetting("youtube.apiKey");
    userId = (await prisma.user.create({ data: { email: `brain-${run}@example.com`, passwordHash: "x" } })).id;
    other = (await prisma.user.create({ data: { email: `brain-other-${run}@example.com`, passwordHash: "x" } })).id;
    brandId = (await prisma.brand.create({ data: { ownerId: userId, name: "iGerald", slug: `igerald-${run}`, timezone: "Europe/Rome" } })).id;
    await setSecretSetting("ai.apiKey", "sk-ant-test");
    await setSetting("ai.provider", "anthropic");
    await setSetting("ai.model", "claude-test");
    await setSecretSetting("youtube.apiKey", "yt-test");
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => {
    await prisma.job.deleteMany({ where: { brandId } });
    await prisma.user.deleteMany({ where: { id: { in: [userId, other] } } });
    for (const k of ["ai.provider", "ai.model", "ai.baseUrl"]) saved[k] === null || saved[k] === undefined ? await prisma.systemSetting.deleteMany({ where: { key: k } }) : await setSetting(k, saved[k] as string);
    await setSecretSetting("ai.apiKey", (saved["ai.apiKey"] as string) ?? null);
    await setSecretSetting("youtube.apiKey", (saved["youtube.apiKey"] as string) ?? null);
  });

  it("refuses to start without a niche, and another owner cannot start or change it", async () => {
    await expect(brain.startResearch(userId, brandId, "manual")).rejects.toThrow(/niche/);
    await expect(brain.saveBrainSettings(other, brandId, { niche: "x" })).rejects.toThrow(/not found/);
    await brain.saveBrainSettings(userId, brandId, { enabled: true, niche: "AI tools for small businesses", keywords: ["AI tools small business"], platforms: ["linkedin", "instagram", "tiktok"], ideasPerRun: 2 });
    await expect(brain.startResearch(other, brandId, "manual")).rejects.toThrow(/not found/);
  });

  it("runs: YouTube's most-viewed videos and web search go in, patterns, sources and ideas come out", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(String(url));
      if (String(url).includes("/youtube/v3/search")) return new Response(JSON.stringify({ items: [{ id: { videoId: "abc" } }] }));
      if (String(url).includes("/youtube/v3/videos")) return new Response(JSON.stringify({ items: [{ id: "abc", snippet: { title: "Viral AI tools", channelTitle: "Chan", publishedAt: "2026-12-10T00:00:00Z" }, statistics: { viewCount: "1200000" }, contentDetails: { duration: "PT45S" } }] }));
      if (String(url).endsWith("/messages")) {
        const body = JSON.parse(String(init!.body));
        expect(body.tools[0].type).toBe("web_search_20250305");
        expect(body.messages[0].content).toContain("Viral AI tools"); // YouTube findings were given to the model
        return new Response(JSON.stringify({ stop_reason: "end_turn", usage: { input_tokens: 900, output_tokens: 400, server_tool_use: { web_search_requests: 3 } }, content: [
          { type: "web_search_tool_result", content: [{ type: "web_search_result", url: "https://news.example/trend", title: "Trend report" }] },
          { type: "text", text: JSON.stringify(answer) },
        ] }));
      }
      return new Response("{}", { status: 404 });
    }));
    const r = await brain.startResearch(userId, brandId, "manual");
    expect(await brain.startResearch(userId, brandId, "manual")).toMatchObject({ id: r.id }); // a second press does not start a second run
    const out = await brain.researchJob(r.id);
    expect(out).toMatchObject({ ideas: 2, webSearches: 3 });
    const saved = await prisma.researchRun.findUniqueOrThrow({ where: { id: r.id } });
    expect(saved.status).toBe("done");
    expect((saved.sources as Array<{ kind: string }>).map((s) => s.kind).sort()).toEqual(["web", "youtube"]);
    const ideas = await prisma.contentIdea.findMany({ where: { runId: r.id }, orderBy: { title: "asc" } });
    const a = ideas.find((i) => i.title.startsWith("3 AI"))!;
    expect(a.status).toBe("proposed");
    expect(a.platforms).toEqual(["linkedin", "tiktok"]); // a platform the owner did not pick (youtube) is dropped
    expect(a.hashtags).toEqual(["#ai", "#productivity"]);
    expect(a.sourceUrls).toEqual(["https://example.com/a"]);
    const tiktok = (a.slots as Array<{ platform: string; at: string }>).find((s) => s.platform === "tiktok")!;
    const local = new Date(new Date(tiktok.at).getTime() + 60 * 60_000); // Rome is UTC+1 in December
    expect([local.getUTCDay(), local.toISOString().slice(11, 16)]).toEqual([3, "18:30"]); // Wednesday 18:30 in Rome
    expect(await prisma.notification.count({ where: { brandId, title: { contains: "waiting for your approval" } } })).toBe(1);
  });

  it("a bad answer fails the run and says why", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).endsWith("/messages") ? new Response(JSON.stringify({ content: [{ type: "text", text: "sorry" }] })) : new Response(JSON.stringify({ items: [] })))));
    const r = await prisma.researchRun.create({ data: { brandId } });
    await expect(brain.researchJob(r.id)).rejects.toThrow(/expected format/);
    expect((await prisma.researchRun.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("failed");
  });

  it("approval: nothing posts without a connected account; Instagram waits for the video; TikTok goes to its folder; another owner cannot decide", async () => {
    const [a, b] = await prisma.contentIdea.findMany({ where: { brandId, status: "proposed" }, orderBy: { title: "asc" } });
    await expect(brain.decideIdea(other, a!.id, { action: "approve" })).rejects.toThrow(/not found/);
    const approved = await brain.decideIdea(userId, a!.id, { action: "approve", caption: "Edited caption" });
    expect(approved.status).toBe("approved");
    expect(approved.caption).toBe("Edited caption");
    expect(approved.note).toMatch(/linkedin: no connected account/);
    expect(await prisma.post.count({ where: { brandId } })).toBe(0);
    await prisma.socialAccount.create({ data: { brandId, provider: "instagram", externalAccountId: `ig-${run}`, displayName: "IG", status: "connected" } });
    const ig = await brain.decideIdea(userId, b!.id, { action: "approve" });
    expect(ig.note).toMatch(/instagram: waiting for the video/);
    await expect(brain.decideIdea(userId, a!.id, { action: "reject" })).resolves.toMatchObject({ status: "rejected" });

    const slot = (a!.slots as Array<{ platform: string; at: string }>).find((s) => s.platform === "tiktok")!;
    await prisma.contentIdea.update({ where: { id: a!.id }, data: { status: "approved" } });
    const folders = await brain.tiktokFolders(userId, brandId, new Date(slot.at));
    expect(folders.map((f) => f.day)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
    const wed = folders[2]!;
    expect(wed.times).toEqual([{ time: "18:30", items: [expect.objectContaining({ ideaId: a!.id, caption: "Edited caption" })] }]);
    expect(folders.filter((f) => f.day !== "Wednesday").every((f) => f.times.length === 0)).toBe(true);
    expect(brain.tiktokPostText({ caption: "Hi", hashtags: ["#a", "#b"] })).toBe("Hi\n\n#a #b\n");
    await expect(brain.tiktokFolders(other, brandId, new Date())).rejects.toThrow(/not found/);
  });

  it("the weekly scheduler arms one run per week for workspaces with the brain on", async () => {
    const now = new Date("2026-12-21T06:00:00Z");
    await brain.armWeeklyResearch(now);
    await brain.armWeeklyResearch(now);
    expect(await prisma.job.count({ where: { type: "brain_weekly", dedupeKey: `brain_weekly:${brandId}:2026-W52` } })).toBe(1);
  });
});
