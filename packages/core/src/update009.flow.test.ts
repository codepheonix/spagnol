/**
 * Update 009, the whole path of a tutorial with a stand-in model: a recording with its log becomes a planned lesson, a script that may
 * only speak about recorded steps, an educational review, and a storyboard handed to the video engine. A second model reviews when one is set.
 * Statements about the law need a stored official source and always wait for a person.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";

process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.AUTH_SECRET ??= randomBytes(32).toString("base64");
vi.mock("./settings.js", async (orig) => ({ ...(await orig<typeof import("./settings.js")>()), getAiConfig: async () => ({ provider: "openai", apiKey: "test-key-not-real", baseUrl: "https://api.openai.com/v1", model: "stand-in" }) }));

const { prisma } = await import("@sm/db");
(await import("./routing.js")).usePriceList(new Map([["openai/stand-in", { input: 0.000001, output: 0.000002, source: "test list" }], ["openai/second-reader", { input: 0.000001, output: 0.000002, source: "test list" }]]));
const camp = await import("./campaign.js");
const k = await import("./knowledge.js");

let dbOk = false;
try { await prisma.$queryRaw`SELECT 1`; dbOk = true; } catch { dbOk = false; }
const run = Date.now().toString(36);

const LOG = { program: "Jan", version: "0.8.8", system: "Linux, 2 cores", screen: [1024, 1536], recordedAt: "2026-12-23T09:19:00Z", synthetic: "No real data.", notes: ["On two cores the answer took about a minute."], sources: [{ title: "Jan, official site", url: "https://jan.ai/download" }],
  steps: [{ n: 1, t0: 1, t1: 4, action: "click", label: "Click “Let's start”", at: 2.2, x: 512, y: 941, rect: [184, 896, 656, 90] }, { n: 2, t0: 4, t1: 8, action: "click", label: "Click “Download”", at: 5.1, x: 727, y: 898, rect: [654, 872, 146, 52] }, { n: 3, t0: 8, t1: 60, action: "show", label: "The model downloads (2.8 GB)", rect: [160, 740, 704, 260] }, { n: 4, t0: 61, t1: 64, action: "type", label: "Type a first request", text: "Write a short email", rect: [12, 690, 1000, 200] }, { n: 5, t0: 64, t1: 120, action: "show", label: "The model writes its answer on this computer", rect: [0, 70, 1024, 760], read: "Subject: Request for Invoice 2041" }] };
const LESSON = { audience: "private", level: "beginner", series: "Local AI Academy", problem: "You want an AI assistant that runs on your own computer.", objective: "Install Jan, download a first model and ask it a question.", prerequisites: ["A computer with 8 GB of memory"], actions: [{ step: 1, text: "Start the set-up" }, { step: 2, text: "Download the proposed model" }, { step: 4, text: "Type a request" }], untested: [], expectedResult: "The model answers in the chat window.", verification: "The answer appears in the chat.", limitations: ["On a small computer one answer takes about a minute."], takeaway: "One download, then the model answers on your machine.", nextLesson: "Choosing a suitable model" };
const SCRIPT = { title: "Install a local AI and ask your first question", opening: { say: "This answer was written on this computer, by Jan 0.8.8.", step: 5 }, context: { say: "Here is how to set it up yourself, step by step." }, steps: [{ step: 1, say: "Open Jan and click Let's start.", chip: "Click “Let's start”" }, { step: 2, say: "Click Download. The model is 2.8 GB.", chip: "Click “Download”" }, { step: 4, say: "Type your request and send it.", chip: "Type a request" }], result: { say: "The model writes the answer here, in the chat.", step: 5 }, limitation: { heading: "It is slow on small computers", say: "On two cores this answer took about a minute." }, closing: { say: "Follow for the next lesson.", next: "Choosing a suitable model" }, caption: "A local AI model, installed step by step with Jan 0.8.8.", hashtags: ["#localai", "#jan", "#tutorial"] };
const SCRIPT_IT = { ...SCRIPT, title: "Installa un'AI locale e fai la prima domanda", opening: { say: "Questa risposta è stata scritta su questo computer, da Jan 0.8.8.", step: 5 }, context: { say: "Ecco come configurarlo da soli, un passo alla volta." }, steps: [{ step: 1, say: "Apri Jan e clicca Let's start.", chip: "Clicca “Let's start”" }, { step: 2, say: "Clicca Download. Il modello pesa 2,8 GB.", chip: "Clicca “Download”" }, { step: 4, say: "Scrivi la tua richiesta e inviala.", chip: "Scrivi una richiesta" }], result: { say: "Il modello scrive la risposta qui, nella chat.", step: 5 }, limitation: { heading: "È lento sui computer piccoli", say: "Con due core questa risposta ha richiesto circa un minuto." }, closing: { say: "Seguimi per la prossima lezione.", next: "Scegliere il modello adatto" }, caption: "Un modello AI locale, installato passo dopo passo con Jan 0.8.8.", hashtags: ["#ailocale", "#jan", "#tutorial"] };
const LAW = { claim: "In intellectual professions AI systems may be used only for instrumental and support activities, and the client is told about their use.", kind: "enacted", source: "Gazzetta Ufficiale", url: "https://www.gazzettaufficiale.it/eli/id/2025/09/25/25G00143/sg", lawTitle: "Legge 23 settembre 2025, n. 132", article: "Art. 13", paragraph: "commi 1 e 2", published: "25 September 2025", applicableFrom: "10 October 2025", jurisdiction: "Italy", affects: "Members of intellectual professions", exceptions: "", lastVerified: "2026-12-23", wording: "" } as const;

describe.skipIf(!dbOk)("a tutorial from a recording, through the campaign", () => {
  let owner = "", brandId = "", clipId = "", said: Array<{ system: string; user: string; model: string }> = [];
  const serve = (o: { script?: (lang: string) => unknown; review?: object } = {}) => vi.stubGlobal("fetch", vi.fn(async (_u: unknown, init: { body: string }) => {
    const b = JSON.parse(init.body) as { model: string; messages: Array<{ role: string; content: string }> }, system = b.messages.find((m) => m.role === "system")!.content, user = b.messages.find((m) => m.role === "user")!.content; said.push({ system, user, model: b.model });
    const out = /read the owner's instruction/.test(system) ? { pieces: [{ platform: "tiktok", kind: "video", about: "how to install and start using a local AI model" }], languages: ["en", "it"] }
      : /marketing director/.test(system) ? { items: [{ format: /video_tutorial/.test(user) ? "video_tutorial" : "video_explainer", pillar: [...user.matchAll(/Pillars: "([^"]+)"/g)][0]?.[1] ?? "Local LLMs", subject: "how to install and start using a local AI model with Jan", why: "People ask how to begin.", audience: "Private individuals", angle: "Show every click, then the first answer.", source: 0, clips: [clipId] }] }
      : /You plan ONE lesson/.test(system) ? LESSON
      : /You review the script/.test(system) ? (o.review ?? { canRepeat: { answer: "yes", why: "Every click is shown." }, teachesOneThing: { answer: "yes", why: "Installing and asking." }, openingEarnsAttention: { answer: "yes", why: "Starts on the result." }, honestAboutLimits: { answer: "yes", why: "Names the speed." } })
      : (o.script?.(/Italian/.test(system) && !/English edition/.test(user) ? "it" : /Italian edition/.test(user) || /Write in Italian/.test(system) ? "it" : "en") ?? (/Italian edition|in Italian\b/.test(`${system} ${user}`.slice(0, 4000)) && /Italian edition/.test(user) ? SCRIPT_IT : SCRIPT));
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) } }], usage: { prompt_tokens: 10, completion_tokens: 10 } }), { status: 200, headers: { "content-type": "application/json" } }); }));
  const SETTINGS = { mode: "approval", maxSpendUsd: 5, providers: ["openai"], languages: ["en"], pillars: ["Local LLMs", "AI and Italian law"], excluded: [], slots: [], sources: [] };

  beforeAll(async () => {
    owner = (await prisma.user.create({ data: { email: `u9-${run}@test.local`, passwordHash: "x" } })).id;
    brandId = (await prisma.brand.create({ data: { ownerId: owner, name: "Update 9 test", slug: `u9-${run}`, websiteUrl: "https://example.it/" } })).id;
    const m = await prisma.mediaAsset.create({ data: { brandId, originalName: "install.mp4", mimeType: "video/mp4", sizeBytes: 10, storageKey: `k-${randomBytes(6).toString("hex")}`, status: "ready", checksum: randomBytes(8).toString("hex") } });
    clipId = (await prisma.footageClip.create({ data: { brandId, mediaId: m.id, source: "upload", licence: "Owned by the workspace", shows: "Screen recording: installing the Jan desktop app, downloading a local AI model and asking a first question", steps: LOG, seconds: 125, width: 1024, height: 1536, createdById: owner } })).id;
  });
  afterEach(() => { vi.unstubAllGlobals(); said = []; });
  afterAll(async () => { await prisma.user.deleteMany({ where: { id: owner } }); await prisma.$disconnect(); });

  it("plans the lesson, writes only what was recorded, reviews it and hands a storyboard to the engine, once per language", async () => {
    await camp.saveAutopilot(owner, brandId, SETTINGS, { recentAuth: false });
    serve();
    const c = await camp.startCampaign(owner, brandId, "Make one TikTok tutorial: how to install and start using a local AI model. English and Italian.", "manual", { fromInstruction: true });
    for (let i = 0; i < 8; i++) await camp.campaignRunJob(c.id);
    const got = await camp.getCampaign(owner, c.id), [en, it2] = got.items;
    expect(got.items.map((i) => [i.format, i.language])).toEqual([["video_tutorial", "en"], ["video_tutorial", "it"]]);
    const brief = en!.brief as unknown as { edu: typeof LESSON; sources: Array<{ title: string; url: string; kind: string }>; clips: string[] };
    expect(brief.clips).toEqual([clipId]); expect(brief.edu.objective).toBe(LESSON.objective);
    expect(brief.sources.map((s) => s.kind)).toEqual(["recording", "official"]); expect(brief.sources[0]!.title).toMatch(/Jan 0\.8\.8: our own screen recording of 2026-12-23/);
    // The Italian edition keeps the same lesson; the plan was asked for once.
    expect((it2!.brief as unknown as { edu: typeof LESSON }).edu.objective).toBe(LESSON.objective); expect(said.filter((a) => /You plan ONE lesson/.test(a.system))).toHaveLength(1);
    // The planner saw the recorded steps; the writer was told it may speak only about the planned ones.
    const planner = said.find((a) => /You plan ONE lesson/.test(a.system))!, writer = said.find((a) => /Tutorial built on a real screen recording/.test(a.system))!;
    expect(planner.user).toContain("2. [the viewer does this] Click “Download”"); expect(writer.system + writer.user).toMatch(/Jan 0\.8\.8/); expect(writer.system + writer.user).toMatch(/only|ONLY/);
    // Both wait for rendering: the review exists, is not finished, and nothing is refused.
    for (const i of [en!, it2!]) {
      if (i.status !== "producing") console.log(i.language, i.status, i.error, JSON.stringify((i.qc as { checks: Array<{ ok: boolean | null }> }).checks.filter((x) => x.ok === false)));
      expect(i.status).toBe("producing");
      const qc = i.qc as unknown as { ok: boolean; education: { score: number; pending: string[]; mandatory: string[]; reviewer: string | null; passed: boolean } };
      expect(qc.ok).toBe(true); expect(qc.education.mandatory).toEqual([]); expect(qc.education.pending.length).toBeGreaterThan(0); expect(qc.education.passed).toBe(false); expect(qc.education.reviewer).toBeNull();
    }
    // The engine got a lesson storyboard whose scenes sit on the recording's own seconds.
    const projects = await prisma.videoProject.findMany({ where: { brandId }, include: { variants: true }, orderBy: { createdAt: "asc" } });
    expect(projects).toHaveLength(2);
    const plan = projects[0]!.variants[0]!.storyboard as unknown as { lesson: boolean; lang: string; beats: Array<{ beat: string; from?: number; chip?: string; clip?: string }> };
    expect(plan.lesson).toBe(true); expect(plan.lang).toBe("en"); expect(plan.beats.map((b) => b.beat)).toEqual(["demo", "demo", "demo", "demo", "demo", "demo", "card", "lesson_end"]);
    expect(plan.beats[2]).toMatchObject({ chip: "Click “Let's start”", from: 1.2, to: 3.8 });   // Update 011: a second before the click to a second and a half after
    expect((projects[1]!.variants[0]!.storyboard as unknown as { lang: string; voice: string })).toMatchObject({ lang: "it", voice: "im_nicola" });
    // The record of the run names every step, including the lesson plan.
    const h = await camp.campaignHistory(owner, c.id); expect(h.steps.map((s) => s.step)).toEqual(expect.arrayContaining(["lineup", "plan", "lesson1", "item1", "item2"]));
  });

  it("refuses a script that describes a step the recording does not have, or promises what nobody can keep", async () => {
    await prisma.campaign.updateMany({ where: { brandId }, data: { status: "review" } }); await prisma.campaignItem.deleteMany({ where: { campaign: { brandId } } });
    serve({ script: () => ({ ...SCRIPT, steps: [...SCRIPT.steps, { step: 5, say: "It answers with no latency and zero exposure.", chip: "Instant" }] }) });
    await camp.saveAutopilot(owner, brandId, { ...SETTINGS, languages: ["en"] }, { recentAuth: false });
    const c = await camp.startCampaign(owner, brandId, "Make one TikTok tutorial: how to install and start using a local AI model. English only.", "manual", { fromInstruction: true });
    for (let i = 0; i < 8; i++) await camp.campaignRunJob(c.id);
    const item = (await camp.getCampaign(owner, c.id)).items[0]!, checks = (item.qc as unknown as { checks: Array<{ name: string; ok: boolean | null; detail: string }> }).checks;
    expect(item.status).toBe("held"); expect(item.attempts).toBe(2);
    expect(checks.filter((x) => x.ok === false).map((x) => x.name)).toEqual(expect.arrayContaining(["Absolute promises", "Educational review"]));
    expect(await prisma.videoProject.count({ where: { brandId, createdAt: { gt: c.createdAt } } })).toBe(0);
  });

  it("asks a second model when one is set for checking, and finishes the review on the rendered video", async () => {
    await prisma.campaign.updateMany({ where: { brandId }, data: { status: "review" } }); await prisma.campaignItem.deleteMany({ where: { campaign: { brandId } } });
    serve({ review: { canRepeat: { answer: "yes", why: "Every click is shown." }, teachesOneThing: { answer: "yes", why: "One task." }, openingEarnsAttention: { answer: "no", why: "It opens on a statement, not on a problem." }, honestAboutLimits: { answer: "yes", why: "Names the speed." } } });
    await camp.saveAutopilot(owner, brandId, { ...SETTINGS, routes: { qa: { provider: "openai", model: "second-reader", fallbacks: [] } } }, { recentAuth: false });
    const c = await camp.startCampaign(owner, brandId, "Make one TikTok tutorial: how to install and start using a local AI model. English only.", "manual", { fromInstruction: true });
    for (let i = 0; i < 8; i++) await camp.campaignRunJob(c.id);
    const item = (await camp.getCampaign(owner, c.id)).items[0]!, before = item.qc as unknown as { education: { reviewer: string | null; score: number; lines: Array<{ name: string; points: number; of: number }> }; review: { model: string; openingEarnsAttention: { answer: string } } };
    expect(said.find((a) => /You review the script/.test(a.system))!.model).toBe("second-reader"); expect(said.find((a) => /Tutorial built on a real screen recording/.test(a.system))!.model).toBe("stand-in");
    expect(item.status).toBe("producing"); expect(before.education.reviewer).toBe("openai: second-reader");
    expect(before.education.lines.find((l) => l.name === "A viewer could repeat the task")).toMatchObject({ points: 5, of: 5 }); expect(before.education.lines.find((l) => l.name === "The opening earns attention honestly")!.points).toBe(0);
    // The engine reports a finished video: the recording fills most of it, the narration was understood, there is a cover.
    const v = await prisma.videoVariant.findFirstOrThrow({ where: { projectId: item.projectId! } }), mk = async (n: string, t: string) => (await prisma.mediaAsset.create({ data: { brandId, originalName: n, mimeType: t, sizeBytes: 10, storageKey: `k-${randomBytes(6).toString("hex")}`, status: "ready", checksum: randomBytes(8).toString("hex") } })).id;
    await prisma.videoVariant.update({ where: { id: v.id }, data: { status: "awaiting_approval", mediaId: await mk("t.mp4", "video/mp4"), thumbnailMediaId: await mk("t.jpg", "image/jpeg"), qc: { checks: [{ name: "narration", ok: true }], scenes: [{ type: "demo", dur: 30, seconds: 24, words: 60 }, { type: "card", dur: 5, seconds: 4, words: 10 }, { type: "end", dur: 3, seconds: 2, words: 5 }] } } });
    await camp.videoSettled(item.projectId!);
    const done = (await camp.getCampaign(owner, c.id)).items[0]!, e = (done.qc as unknown as { education: { score: number; passed: boolean; pending: string[]; reviewer: string | null; lines: Array<{ name: string; points: number; of: number }> } }).education;
    expect(e.pending).toEqual([]); expect(e.reviewer).toBe("openai: second-reader"); expect(e.lines.find((l) => l.name === "The opening earns attention honestly")!.points).toBe(0);   // the reader's "no" is still a "no" after rendering
    expect(e.score).toBe(97); expect(e.passed).toBe(true); expect(done.status).toBe("ready"); expect(done.mediaIds).toHaveLength(2);
    // A video whose narration was not understood is held whatever else it scores.
    await prisma.campaignItem.update({ where: { id: item.id }, data: { status: "producing" } });   // as when the video is made again
    await prisma.videoVariant.update({ where: { id: v.id }, data: { qc: { checks: [{ name: "narration", ok: false }], scenes: [{ type: "demo", dur: 30, seconds: 24, words: 60 }] } } });
    await camp.videoSettled(item.projectId!);
    const held = (await camp.getCampaign(owner, c.id)).items[0]!; expect(held.status).toBe("held"); expect(held.error).toMatch(/refused whatever the score/);
  });

  it("stores a statement about the law only with its official source, and a piece that uses one always waits for a person", async () => {
    await expect(k.saveKnowledge(owner, brandId, k.knowledgeSchema.parse({ category: "legal", title: "Art. 13", body: "x", approved: true, legal: LAW }))).resolves.toMatchObject({ status: "approved", sourceUrl: LAW.url, body: LAW.claim });
    expect(k.knowledgeSchema.safeParse({ category: "legal", title: "Art. 13", body: "Professionals must disclose AI.", approved: true }).success).toBe(false);
    expect(k.knowledgeSchema.safeParse({ category: "legal", title: "Art. 13", body: "x", approved: true, legal: { ...LAW, url: "", lastVerified: "yesterday" } }).success).toBe(false);
    const draft = await prisma.knowledgeItem.create({ data: { brandId, category: "legal", title: "Half a claim", body: "The law requires something.", origin: "owner", status: "draft", data: { claim: "x" } } });
    await expect(k.setKnowledgeApproved(owner, draft.id, true)).rejects.toThrow(/official source/);
    // General business facts do not carry legal statements; the campaign loads them on their own.
    expect(await k.knowledgeBrief(brandId, "Article 13 intellectual professions", 2000)).not.toContain("instrumental and support");
    const supported = camp.lessonChecks({ ok: true, checks: [] }, { text: "Article 13 of Law 132/2025 covers intellectual professions.", legal: [LAW], tutorial: null });
    expect(supported.legal).toMatchObject({ needed: true, verified: true }); expect(supported.legal!.claims[0]).toMatchObject({ article: "Art. 13", lastVerified: "2026-12-23" });
  });
});
