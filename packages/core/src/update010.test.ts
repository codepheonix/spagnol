/**
 * Update 010. The continuous service: providers that say what they can and cannot do, a calendar that always reaches thirty days
 * ahead in the owner's time zone, a director that may only propose what discovery found, and learning that ignores test figures.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.AUTH_SECRET ??= randomBytes(32).toString("base64");
const { prisma } = await import("@sm/db");
const c = await import("./continuous.js");
const e = await import("./editorial.js");
const au = await import("./autonomy.js");
const cmp = await import("./comparison.js");
const { STAGED } = await import("./qc.js");

let dbOk = false;
try { await prisma.$queryRaw`SELECT 1`; dbOk = true; } catch { dbOk = false; }
const run = Date.now().toString(36);

describe("time and the calendar's rules", () => {
  it("keeps the wall-clock time across the daylight-saving change in Rome", () => {
    expect(e.zonedToUtc("2026-12-24", "09:00", "Europe/Rome").toISOString()).toBe("2026-12-24T08:00:00.000Z");
    expect(e.zonedToUtc("2027-03-27", "09:00", "Europe/Rome").toISOString()).toBe("2027-03-27T08:00:00.000Z");
    expect(e.zonedToUtc("2027-03-28", "09:00", "Europe/Rome").toISOString()).toBe("2027-03-28T07:00:00.000Z");   // summer time began that night
    expect(e.dayIn(new Date("2026-12-23T23:30:00Z"), "Europe/Rome")).toBe("2026-12-24");
  });
  it("spreads a platform's days over the week", () => {
    expect(e.weekdaysFor(0)).toEqual([]); expect(e.weekdaysFor(7)).toHaveLength(7);
    const three = e.weekdaysFor(3); expect(new Set(three).size).toBe(3);
  });
  it("gives levels so the whole set moves to the mix the owner set", () => {
    const plan = e.levelPlan({ beginner: 0, intermediate: 0, advanced: 0, business: 0 }, 20, { beginner: 30, intermediate: 25, advanced: 25, business: 20 });
    const n = (l: string) => plan.filter((x) => x === l).length;
    expect([n("beginner"), n("intermediate"), n("advanced"), n("business")]).toEqual([6, 5, 5, 4]);
    // A set that already has too many beginner pieces gets none next.
    expect(e.levelPlan({ beginner: 9, intermediate: 1, advanced: 1, business: 1 }, 3, { beginner: 30, intermediate: 25, advanced: 25, business: 20 })).not.toContain("beginner");
  });
});

describe("what the director may propose", () => {
  const material = [
    { n: 1, id: "a", title: "Qwen releases a new open-weight model", source: "Hugging Face", platform: "huggingface", kind: "news", reliability: "official", url: "https://huggingface.co/Qwen/x", date: "2026-12-22" },
    { n: 2, id: "b", title: "People argue about local models", source: "Hacker News", platform: "hackernews", kind: "discussion", reliability: "community", url: "https://news.ycombinator.com/item?id=1", date: "2026-12-22" },
  ];
  const one = (o: object) => ({ title: "What the new Qwen model changes for a laptop", subject: "Qwen", series: "", audience: "private", platform: "youtube", form: "news", durationSec: 60, why: "It was released this week.", demonstrations: "", hook: "", sources: [1], breaking: false, ...o });
  it("drops a subject with no discovered item behind it, and one that repeats", () => {
    const r = e.siftProposals({ briefs: [one({}), one({ title: "An invented subject nobody found", sources: [9] }), one({ title: "What the new Qwen model changes for a laptop today" })] }, ["beginner", "advanced", "business"], material, []);
    expect(r.keep).toHaveLength(1); expect(r.keep[0]!.level).toBe("beginner"); expect(r.keep[0]!.sourcesFull[0]).toMatchObject({ kind: "registry" });
    expect(r.dropped.join(" ")).toMatch(/no discovered item/); expect(r.dropped.join(" ")).toMatch(/repeats/);
  });
  it("a tutorial needs a recording that exists, once; a comparison needs measurements on file", () => {
    const recs = [{ id: "rec1", shows: "Jan answering with the network cut" }];
    const r = e.siftProposals({ briefs: [one({ title: "Check that your local assistant works offline", form: "tutorial", shows: "recording", recording: "A" }), one({ title: "Fine-tune a large model on a laptop", form: "tutorial", shows: "recording", recording: "B" }), one({ title: "A second lesson from the same recording", form: "tutorial", shows: "recording", recording: "A" }), one({ title: "Which small model is faster", form: "comparison", shows: "measured_comparison" })] }, ["beginner", "beginner", "beginner", "advanced"], material, [], { recordings: recs, measuredModels: [] });
    expect(r.keep.map((k) => k.title)).toEqual(["Check that your local assistant works offline", "Which small model is faster"]); expect(r.keep[0]!.recordingId).toBe("rec1");
    expect(r.dropped.join(" ")).toMatch(/none exists that shows this/); expect(r.dropped.join(" ")).toMatch(/already serves another tutorial/); expect(r.keep.find((k) => k.title === "Which small model is faster")).toMatchObject({ evidence: "sources", shows: "source_text" });   // Update 011: made from what the sources publish, and says so
    expect(e.siftProposals({ briefs: [one({ title: "Which chatbot do people prefer", form: "comparison", sources: [2] })] }, ["advanced"], material, []).dropped.join(" ")).toMatch(/only community posts were cited/);
    const ok = e.siftProposals({ briefs: [one({ title: "Qwen2.5 and Ministral on two CPU cores", subject: "Qwen2.5 Ministral", form: "comparison", shows: "measured_comparison" })] }, ["advanced"], material, [], { measuredModels: ["Qwen2.5 0.5B", "Ministral 3 8B"] });
    expect(ok.keep).toHaveLength(1); expect(ok.keep[0]!.shows).toBe("measured_comparison"); expect(ok.keep[0]!.evidence).toBe("measured");
  });
  it("keeps a series, an audience, a length and \"breaking\" only when they fit", () => {
    const r = e.siftProposals({ briefs: [one({ title: "What Google published this week", series: "Hermes Weekly", audience: "enthusiasts", durationSec: 360, platform: "linkedin", breaking: true })] }, ["business"], material, [], { now: new Date("2026-12-23T12:00:00Z") });
    const k = r.keep[0]!; expect(k.series).toBe(""); expect(k.audience).toBe("business"); expect(k.durationSec).toBe(60); expect(k.breaking).toBe(true); expect(k.notes.join(" ")).toMatch(/Hermes Weekly/);
    expect(e.siftProposals({ briefs: [one({ breaking: true, sources: [2] })] }, ["beginner"], material, [], { now: new Date("2026-12-23T12:00:00Z") }).keep[0]!.breaking).toBe(false);   // only a community post behind it
    expect(e.seriesFits("Chinese AI Models", "Fine-tuning Mistral")).toBe(false); expect(e.seriesFits("Chinese AI Models", "Qwen on a laptop")).toBe(true); expect(e.seriesFits("Local AI Academy", "anything")).toBe(true);
    expect(e.clampDuration("business_post", "linkedin", 120)).toBe(0); expect(e.clampDuration("tutorial", "youtube", 20)).toBe(45); expect(e.clampDuration("explainer", "youtube", 2000)).toBe(900);
  });
  it("looks up the names in a title, and takes \"Breaking\" out of a title that is not", () => {
    expect(e.keyTerms("Inferrax: How This Rust Engine Runs a 95B MoE Model in Just 23GB of RAM")).toEqual(["95B", "MoE", "23GB"]);
    expect(e.keyTerms("The Offline Workspace That Could Replace Google Docs for AI Agents")).toEqual([]);   // ordinary words are not looked up
    expect(e.keyTerms("Why Qwen4-35B is licensed differently from GLM-5.4")).toEqual(["Qwen4-35B", "GLM-5.4"]);
    expect(e.keyTerms("Nested-MoE: The Breakthrough Technique That Lets AI Models Grow Without More Memory")[0]).toBe("Nested-MoE");
    expect(e.keyTerms("Decoding Open-Source AI Model Licenses: What Your Business Needs to Know")).toEqual([]);
    const r = e.siftProposals({ briefs: [one({ title: "Breaking: Why you should move to local models", breaking: true, sources: [2] })] }, ["beginner"], material, [], { now: new Date("2026-12-23T12:00:00Z") });
    expect(r.keep[0]!.title).toBe("Why you should move to local models"); expect(r.keep[0]!.breaking).toBe(false);
  });
  it("reads the briefs that arrived whole when the answer was cut off", () => {
    const cut = '{"briefs": [{"title":"A whole one {with a brace}","n":1},{"title":"Another \\"quoted\\" one","n":2},{"title":"Cut in the mid';
    expect(e.salvageBriefs(cut)!.briefs).toHaveLength(2); expect(e.salvageBriefs("no json here")).toBeNull(); expect(e.salvageBriefs('{"briefs": [{"title":"cu')).toBeNull();
  });
  it("does not let community posts alone count as research", () => {
    expect(e.verifyBrief([{ kind: "community" }, { kind: "community" }]).ok).toBe(false);
    expect(e.verifyBrief([{ kind: "registry" }]).ok).toBe(false);
    expect(e.verifyBrief([{ kind: "registry" }, { kind: "community" }]).ok).toBe(true);
  });
  it("tells the model its levels are fixed and that only numbered items count", () => {
    const q = e.proposeRequest({ mission: "Teach.", levels: ["beginner", "business"], material, facts: [], series: [{ name: "Hermes Weekly", next: 3, last: "Lesson two" }], covered: ["Old one"], rejected: [], recordings: [], platforms: ["youtube"], audiences: ["private"] });
    expect(q.system).toMatch(/1\. beginner, 2\. business/); expect(q.system).toMatch(/next lesson: 3/); expect(q.user).toMatch(/do not propose a tutorial/); expect(q.user).toMatch(/community \(an opinion, not a fact\)/);
  });
  it("words the instruction for the content engine from the brief", () => {
    const s = e.briefInstruction({ title: "KV cache explained", platform: "youtube", form: "explainer", level: "advanced", audience: "developers", why: "It decides memory use.", demonstrations: "A measured run.", series: "Local AI Academy", lessonNumber: 4, durationSec: 180 }, ["en", "it"]);
    expect(s).toMatch(/YouTube technical video: KV cache explained/); expect(s).toMatch(/lesson 4/); expect(s).toMatch(/English and Italian editions/); expect(s).toMatch(/measured figures/); expect(s.length).toBeLessThanOrEqual(600);
  });
});

describe("a demonstration nobody filmed", () => {
  it("is recognised when it is told in the first person, in both languages", () => {
    for (const t of ["Ecco, provo a scrivere una nota qui sul laptop.", "Ma non c'è internet, eppure… guarda!", "Apro la stessa app sul cellulare… magicamente compare la mia nota.", "I open the same app on my phone.", "I just asked it to back up all files in one folder.", "Alright—this is my AI agent’s workspace.", "It happily obeyed—now my data is gone!", "But here’s how I caught it: the logs show exactly what it did.", "Ho appena chiesto al modello di cancellare tutto.", "Ecco come l’ho scoperto.", "Guarda cosa succede."]) expect(STAGED.test(t), t).toBe(true);
    for (const t of ["A fake prompt can tell an agent to delete files.", "The paper describes a campaign that targets AI agents.", "Check the licence before commercial use.", "Un agente può essere ingannato da un comando falso."]) expect(STAGED.test(t), t).toBe(false);
  });
});

describe("comparing models on what was measured", () => {
  const base = { version: "file.gguf", quantisation: "Q4_K_M", hardware: "2 CPU cores, 8 GB, no GPU", os: "Linux", backend: "llama-cpp-python 0.3", task: "Short explanation", taskKind: "generation_speed" as const, prompt: "Explain X.", contextTokens: 2048, sampling: { temperature: 0, seed: 7 }, tools: [], measuredAt: "2026-12-22T18:16:51.000Z", source: "own_test" as const };
  it("gives medians with their conditions and never names a winner", () => {
    const c = cmp.compareExperiments([cmp.experimentSchema.parse({ ...base, model: "Small", runs: [{ tokensPerSecond: 28 }, { tokensPerSecond: 30 }] }), cmp.experimentSchema.parse({ ...base, model: "Large", quantisation: "IQ4_XS", runs: [{ tokensPerSecond: 2.8 }, { tokensPerSecond: 2.5 }] })])[0]!;
    expect(c.comparable).toBe(true); expect(c.rows.map((r) => r.tokensPerSecond)).toEqual([29, 2.65]); expect(c.rows[0]!.firstTokenSeconds).toBeNull();
    expect(c.differences.join(" ")).toMatch(/quantisation differs/); expect(c.cautions.join(" ")).toMatch(/does not show which model is better/); expect(c.cautions.join(" ")).toMatch(/Fewer than three runs/);
    expect(c.statements[0]).toMatch(/Small \(Q4_K_M\) wrote 29\.0 tokens a second on 2 CPU cores.*median of 2 runs, 2026-12-22/); expect([...c.statements, ...c.cautions].join(" ")).not.toMatch(/best|winner|beats|faster than/i);
  });
  it("says when the conditions differ, and refuses a published figure without its source", () => {
    const c = cmp.compareExperiments([cmp.experimentSchema.parse({ ...base, model: "A", runs: [{ tokensPerSecond: 10 }] }), cmp.experimentSchema.parse({ ...base, model: "B", hardware: "A laptop with a GPU", runs: [{ tokensPerSecond: 90 }] })])[0]!;
    expect(c.comparable).toBe(false); expect(c.cautions.join(" ")).toMatch(/not a like-for-like comparison/);
    expect(cmp.experimentSchema.safeParse({ ...base, model: "C", source: "published", runs: [{ tokensPerSecond: 50 }] }).success).toBe(false);
  });
});

describe("licences are reported as written", () => {
  it("never calls an unknown licence open", () => {
    expect(c.licenceKind("apache-2.0")).toMatch(/^open licence/); expect(c.licenceKind("cc-by-nc-4.0")).toMatch(/non-commercial/);
    expect(c.licenceKind("other")).toMatch(/maker's own/); expect(c.licenceKind(undefined)).toMatch(/not stated/); expect(c.licenceKind("qwen-research")).toMatch(/research/);
  });
  it("lists every provider with what it cannot do", () => {
    const ids = c.DISCOVERY_PROVIDERS.map((p) => p.id);
    for (const id of ["rss", "hackernews", "github", "huggingface", "arxiv", "youtube", "reddit", "instagram", "tiktok"]) expect(ids).toContain(id);
    expect(c.DISCOVERY_PROVIDERS.find((p) => p.id === "tiktok")!.needs).toBe("unavailable"); expect(c.DISCOVERY_PROVIDERS.find((p) => p.id === "instagram")!.needs).toBe("approval");   // Update 011: TikTok's research tools are closed to a commercial product expect(c.DISCOVERY_PROVIDERS.find((p) => p.id === "youtube")!.needs).toBe("credentials");
    for (const p of c.DISCOVERY_PROVIDERS) expect(p.cannot.length).toBeGreaterThan(0);
  });
});

describe("what may happen to a finished piece on an account", () => {
  const piece = { category: "tutorial", legal: false, checksOk: true, ready: true };
  const d = (o: object) => au.publishDecision({ policy: { ...au.POLICY_DEFAULT, mode: "full", maxPerDay: 2 }, piece, autopilotStopped: false, fullAutopilot: true, sentToday: 0, canPublish: true, ...o });
  it("schedules only when every rule agrees", () => { expect(d({}).action).toBe("schedule"); });
  it("the global pause and the account's pause stop everything", () => {
    expect(d({ autopilotStopped: true }).action).toBe("hold"); expect(d({ policy: { ...au.POLICY_DEFAULT, mode: "full", paused: true } }).action).toBe("hold");
  });
  it("the law and business posts wait for a person in every mode", () => {
    expect(d({ piece: { ...piece, legal: true } }).action).toBe("wait_for_approval"); expect(d({ piece: { ...piece, category: "business_post" } }).action).toBe("wait_for_approval");
  });
  it("each mode does what its name says", () => {
    expect(d({ policy: { ...au.POLICY_DEFAULT, mode: "drafts" } }).action).toBe("draft"); expect(d({ policy: au.POLICY_DEFAULT }).action).toBe("wait_for_approval");
    expect(d({ policy: { ...au.POLICY_DEFAULT, mode: "auto_categories", autoCategories: ["news"] } }).action).toBe("wait_for_approval");
    expect(d({ policy: { ...au.POLICY_DEFAULT, mode: "auto_categories", autoCategories: ["tutorial"] } }).action).toBe("schedule");
    expect(d({ fullAutopilot: false }).action).toBe("wait_for_approval"); expect(d({ sentToday: 2 }).action).toBe("hold"); expect(d({ piece: { ...piece, checksOk: false } }).action).toBe("wait_for_approval");
    expect(d({ piece: { ...piece, ready: false } }).action).toBe("hold"); expect(d({ canPublish: false }).action).toBe("draft");
  });
});

describe.skipIf(!dbOk)("the continuous service on a workspace", () => {
  let owner = "", brandId = "";
  const now = new Date("2026-12-23T10:00:00Z");
  beforeAll(async () => {
    const u = await prisma.user.create({ data: { email: `u10-${run}@example.test`, passwordHash: "x", name: "Test" } }); owner = u.id;
    const b = await prisma.brand.create({ data: { ownerId: owner, name: `U10 ${run}`, slug: `u10-${run}`, kind: "business", settings: { continuous: { on: true, calendar: { perWeek: { youtube: 3, linkedin: 2 }, times: ["09:00", "18:30"], quietDays: ["2026-12-25"] } }, autopilot: { languages: ["en", "it"] } } } }); brandId = b.id;
  });
  afterAll(async () => { if (brandId) await prisma.brand.delete({ where: { id: brandId } }).catch(() => undefined); if (owner) await prisma.user.delete({ where: { id: owner } }).catch(() => undefined); await prisma.$disconnect(); });

  it("a provider that needs approval or credentials is recorded as such and finds nothing", async () => {
    const t = await c.runProvider(brandId, "instagram", "6h", { now }); expect(t.status).toBe("needs_approval"); expect(t.found).toBe(0);
    const k = await c.runProvider(brandId, "tiktok", "6h", { now }); expect(k.status).toBe("unavailable"); expect(k.found).toBe(0);
    const y = await c.runProvider(brandId, "youtube", "6h", { now }); expect(y.status).toBe("needs_credentials");
    const board = await c.providerBoard(brandId);
    expect(board.find((p) => p.id === "instagram")!.state).toBe("approval_required"); expect(board.find((p) => p.id === "tiktok")!.state).toBe("unavailable"); expect(board.find((p) => p.id === "reddit")!.state).toBe("approval_required"); expect(board.find((p) => p.id === "youtube")!.state).toBe("credentials_required");
    expect(board.find((p) => p.id === "arxiv")!.state).toBe("not_run"); expect(board.find((p) => p.id === "arxiv")!.lastResults).toBeNull();
    expect(await prisma.researchItem.count({ where: { brandId } })).toBe(0);   // nothing was put in their place
  });

  it("each cycle is queued once for its time bucket", async () => {
    const t = new Date("2026-12-23T06:10:00Z"); await c.armContinuous(t, brandId); await c.armContinuous(new Date(t.getTime() + 20 * 60_000), brandId);   // only this test's workspace: a test never queues work for a real one
    const jobs = await prisma.job.findMany({ where: { brandId, type: "discovery_cycle" } }); expect(jobs).toHaveLength(3);
    await c.armContinuous(new Date(t.getTime() + 3 * 3600_000), brandId);
    expect(await prisma.job.count({ where: { brandId, type: "discovery_cycle" } })).toBe(4);   // a new three-hour bucket, the same six- and twelve-hour ones
    expect(await prisma.job.count({ where: { brandId, type: "editorial_daily" } })).toBe(1);
  });

  it("the calendar reaches thirty days, skips quiet days and is not made twice", async () => {
    const brand = await prisma.brand.findUniqueOrThrow({ where: { id: brandId } }), cfg = c.continuousOf(brand);
    const made = await e.ensureCalendar(brandId, cfg, ["en", "it"], now); expect(made).toBeGreaterThan(30);
    expect(await e.ensureCalendar(brandId, cfg, ["en", "it"], now)).toBe(0);
    const all = await prisma.calendarEntry.findMany({ where: { brandId }, orderBy: { at: "asc" } });
    expect(all.some((x) => e.dayIn(x.at, "Europe/Rome") === "2026-12-25")).toBe(false);
    expect((all.at(-1)!.at.getTime() - now.getTime()) / 86_400_000).toBeGreaterThan(26);
    expect(new Set(all.map((x) => x.language))).toEqual(new Set(["en", "it"]));
    // The next day adds only what is new at the far end.
    expect(await e.ensureCalendar(brandId, cfg, ["en", "it"], new Date(now.getTime() + 86_400_000))).toBeLessThan(6);
  });

  it("breaking news takes the next place and the brief that was there is not lost", async () => {
    const mk = (title: string, breaking = false) => prisma.editorialBrief.create({ data: { brandId, title, level: "beginner", audience: "private", platform: "youtube", form: "news", why: "x", status: "researched", breaking, sources: [], dayKey: "2026-12-23" } });
    const evergreen = await mk("An evergreen lesson"); expect(await e.fillCalendar(brandId, now)).toBe(1);
    const first = await prisma.calendarEntry.findFirstOrThrow({ where: { brandId, platform: "youtube", at: { gt: now } }, orderBy: { at: "asc" } }); expect(first.briefId).toBe(evergreen.id);
    const news = await mk("Something released today", true); expect(await e.fillCalendar(brandId, now)).toBe(2);
    const after = await prisma.calendarEntry.findUniqueOrThrow({ where: { id: first.id } }); expect(after.briefId).toBe(news.id); expect(after.bumpedBriefId).toBe(evergreen.id);
    const moved = await prisma.calendarEntry.findFirstOrThrow({ where: { brandId, briefId: evergreen.id } }); expect(moved.at.getTime()).toBeGreaterThan(first.at.getTime());
    expect((await prisma.editorialBrief.findUniqueOrThrow({ where: { id: evergreen.id } })).status).toBe("researched");
  });

  it("a held piece frees its place in the calendar for another subject", async () => {
    const camp = await prisma.campaign.create({ data: { brandId, createdById: owner, instruction: "x", weekOf: now, status: "review" } });
    await prisma.campaignItem.create({ data: { campaignId: camp.id, brandId, index: 0, platform: "youtube", format: "short_video", language: "en", brief: {}, status: "held", error: "Quality control held it back." } });
    const b = await prisma.editorialBrief.findFirstOrThrow({ where: { brandId, title: "An evergreen lesson" } }); await prisma.editorialBrief.update({ where: { id: b.id }, data: { status: "prepared", campaignId: camp.id } });
    const r = await au.syncBriefs(brandId); expect(r.changed).toBe(1); expect(r.freed).toBeGreaterThan(0);
    const after = await prisma.editorialBrief.findUniqueOrThrow({ where: { id: b.id } }); expect(after.status).toBe("held"); expect(after.holdReason).toMatch(/Quality control/);
    expect(await prisma.calendarEntry.count({ where: { brandId, briefId: b.id } })).toBe(0);
  });

  it("a rehearsal says what would happen and sends nothing", async () => {
    const posts = await prisma.post.count({ where: { brandId } }), r = await au.rehearsePublishing(owner, brandId, { now });
    expect(r.sent).toBe(0); expect(r.rows.length).toBeGreaterThan(0); expect(r.rows.every((x) => typeof x.why === "string")).toBe(true);
    expect(await prisma.post.count({ where: { brandId } })).toBe(posts);
    await expect(au.rehearsePublishing("someone-else", brandId, { now })).rejects.toThrow(/not found/i);
  });

  it("a place whose time passed without approval is kept as history and the piece moves on", async () => {
    const b = await prisma.editorialBrief.create({ data: { brandId, title: "A piece nobody approved in time", level: "beginner", audience: "private", platform: "linkedin", form: "explainer", why: "x", status: "prepared", sources: [], dayKey: "2026-12-23" } });
    await e.fillCalendar(brandId, now); const first = await prisma.calendarEntry.findFirstOrThrow({ where: { brandId, briefId: b.id }, orderBy: { at: "asc" } });
    const later = new Date(first.at.getTime() + 3600_000); await e.fillCalendar(brandId, later);
    expect((await prisma.calendarEntry.findUniqueOrThrow({ where: { id: first.id } })).status).toBe("skipped");
    const next = await prisma.calendarEntry.findFirstOrThrow({ where: { brandId, briefId: b.id, at: { gt: later } } }); expect(next.status).toBe("filled");
    expect(await prisma.post.count({ where: { brandId } })).toBe(0);
  });

  it("test figures are reported and change no setting", async () => {
    const briefs = await prisma.editorialBrief.findMany({ where: { brandId } });
    for (const [i, v] of [120, 900, 950, 100].entries()) await prisma.performanceReview.create({ data: { brandId, briefId: briefs[i % briefs.length]!.id, platform: "youtube", language: "en", checkpoint: "24h", metrics: { views: v }, source: "test data", test: true } });
    const r = await e.editorialWeeklyJob(brandId, { now, simulated: true }) as { report: { testData: boolean; levelsChanged: boolean; note: string } };
    expect(r.report.testData).toBe(true); expect(r.report.levelsChanged).toBe(false); expect(r.report.note).toMatch(/test data/);
    expect(c.continuousOf(await prisma.brand.findUniqueOrThrow({ where: { id: brandId } })).levels).toEqual({ beginner: 30, intermediate: 25, advanced: 25, business: 20 });
  });
});
