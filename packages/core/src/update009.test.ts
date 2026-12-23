import { describe, expect, it } from "vitest";
import { ABSOLUTES, PRIVACY_CLAIM, checkLesson, demoLogSchema, eduReview, legalCheck, legalClaimSchema, lessonRequest, stepsBrief, tutorialBoard, tutorialContent, tutorialShape, type Lesson } from "./education.js";
import { allot, autopilotSchema, lessonChecks } from "./campaign.js";
import { footagePlanSchema } from "./beats.js";

const LOG = demoLogSchema.parse({ program: "Jan", version: "0.8.8", system: "Linux, 2 cores", screen: [1024, 1536], recordedAt: "2026-12-23T09:19:00Z", synthetic: "Invented documents only.", notes: ["The answer took about a minute."],
  sources: [{ title: "Jan, official site", url: "https://jan.ai/download" }],
  steps: [
    { n: 1, t0: 1, t1: 4, action: "show", label: "First start: Jan says it needs to set up", rect: [180, 700, 380, 70] },
    { n: 2, t0: 4, t1: 8.5, action: "click", label: "Click “Let's start”", at: 6.6, x: 512, y: 941, rect: [184, 896, 656, 90] },
    { n: 3, t0: 9, t1: 13, action: "click", label: "Click “Download”", at: 10.2, x: 727, y: 898, rect: [654, 872, 146, 52] },
    { n: 4, t0: 13, t1: 120, action: "show", label: "The model downloads (2.8 GB)", rect: [160, 740, 704, 260] },
    { n: 5, t0: 121, t1: 124, action: "type", label: "Type a first request", text: "Write a short email", rect: [12, 690, 1000, 200] },
    { n: 6, t0: 124, t1: 200, action: "show", label: "The model writes its answer on this computer", rect: [0, 70, 1024, 760], read: "Subject: Request for Invoice 2041 3 tokens/sec (129 tokens)" },
  ] });
const LESSON: Lesson = { audience: "private", level: "beginner", series: "Local AI Academy", problem: "You want an AI assistant that keeps working on your own computer.", objective: "Install Jan, download a first model and ask it a question.", prerequisites: ["A computer with 8 GB of memory"],
  actions: [{ step: 2, text: "Start the set-up" }, { step: 3, text: "Download the proposed model" }, { step: 5, text: "Type a request" }], untested: [], expectedResult: "The model answers in the chat window.", verification: "The answer appears and the program shows its speed under it.", limitations: ["On a small computer the answer takes about a minute."], takeaway: "A local model needs a download once, then it answers on your machine.", nextLesson: "Choosing a suitable model" };
const SCRIPT = tutorialContent.parse({ title: "Install a local AI and ask your first question", opening: { say: "This answer was written on this computer, by Jan 0.8.8.", step: 6 }, context: { say: "Here is how to set it up yourself." },
  steps: [{ step: 2, say: "Open Jan and click Let's start.", chip: "Click “Let's start”" }, { step: 3, say: "Click Download. The model is 2.8 GB.", chip: "Click “Download”" }, { step: 5, say: "Type your request and send it.", chip: "Type a request" }],
  result: { say: "The model writes the answer here, at 3 tokens a second.", step: 6 }, limitation: { heading: "It is slow on small computers", say: "On 2 cores this answer took about a minute." }, closing: { say: "Follow for the next lesson.", next: "Choosing a suitable model" }, caption: "Local AI, step by step.", hashtags: ["#localai"] });
const KNOWN = { audiences: ["private", "business"], series: ["Local AI Academy"] };

describe("a lesson is planned on what was recorded", () => {
  it("accepts a plan built on recorded steps and refuses slogans, missing steps and a wrong order", () => {
    expect(checkLesson(LESSON, LOG, KNOWN)).toEqual([]);
    expect(checkLesson({ ...LESSON, objective: "Unlock the potential of AI." }, LOG, KNOWN).join(" ")).toMatch(/slogan/);
    expect(checkLesson({ ...LESSON, actions: [{ step: 2, text: "a" }, { step: 9, text: "b" }] }, LOG, KNOWN).join(" ")).toMatch(/not on the recording: 9/);
    expect(checkLesson({ ...LESSON, actions: [{ step: 5, text: "a" }, { step: 2, text: "b" }] }, LOG, KNOWN).join(" ")).toMatch(/not in the order/);
    expect(checkLesson({ ...LESSON, audience: "everyone" }, LOG, KNOWN).join(" ")).toMatch(/not one of the audiences/);
  });
  it("tells the model only what the log holds, and lets it choose only among recorded steps", () => {
    const brief = stepsBrief(LOG); expect(brief).toContain("Jan 0.8.8"); expect(brief).toContain("2. Click “Let's start”"); expect(brief).toContain("3 tokens/sec");
    const q = lessonRequest({ subject: "Install a local AI", platform: "tiktok", log: LOG, audiences: [{ id: "private", name: "Private individuals", topics: ["Offline AI"] }], series: [{ name: "Local AI Academy", audiences: [], about: "" }], episodes: [], business: "" });
    expect(JSON.stringify(q.schema)).toContain('"enum":[1,2,3,4,5,6]'); expect(q.system).toMatch(/ONLY actions/);
    expect(JSON.stringify(tutorialShape(LOG, LESSON).schema)).toContain('"enum":[2,3,5]');
  });
});

describe("the storyboard of a tutorial comes from the log", () => {
  it("places every scene on the step's own seconds and place, opens on the result and ends with the next lesson", () => {
    const v = tutorialBoard(SCRIPT, LOG, { clipId: "clip1", language: "en", series: "Local AI Academy", brandUrl: "https://igerald.it/" }).variants[0]!, plan = footagePlanSchema.parse(v);
    expect(plan.lesson).toBe(true); expect(plan.beats.map((b) => b.beat)).toEqual(["demo", "demo", "demo", "demo", "demo", "demo", "card", "lesson_end"]);
    expect(plan.beats[0]).toMatchObject({ title: SCRIPT.title, focus: null, from: 196.8, to: 200.15 });                 // the last seconds of the result
    expect(plan.beats[2]).toMatchObject({ chip: "Click “Let's start”", n: "1", from: 3.75, to: 8.65, focus: [184, 896, 656, 90], clicks: [{ at: 6.6, x: 512, y: 941 }] });
    expect(plan.beats.at(-1)).toMatchObject({ line: "Choosing a suitable model", url: "igerald.it" }); expect(plan.voice).toBe("am_michael"); expect(plan.lang).toBe("en");
    expect(tutorialBoard(SCRIPT, LOG, { clipId: "c", language: "it" }).variants[0]!.voice).toBe("im_nicola");
    expect(() => tutorialBoard({ ...SCRIPT, steps: [{ step: 9, say: "x", chip: "y" }, ...SCRIPT.steps] }, LOG, { clipId: "c", language: "en" })).toThrow(/step 9, which is not on the recording/);
  });
  it("refuses a lesson storyboard with other scenes, and lesson scenes in an ordinary video", () => {
    const v = tutorialBoard(SCRIPT, LOG, { clipId: "clip1", language: "en" }).variants[0]!;
    expect(footagePlanSchema.safeParse({ ...v, beats: [...v.beats.slice(0, -1), { beat: "kinetic", say: "Words only." }, v.beats.at(-1)] }).success).toBe(false);
    expect(footagePlanSchema.safeParse({ ...v, lesson: false }).success).toBe(false);
  });
});

describe("the educational review", () => {
  const base = { lesson: LESSON, script: SCRIPT, log: LOG, language: "en" as const, qcCritical: [], sources: [{ title: "Jan, official site", url: "https://jan.ai/download", kind: "official" as const }], writer: "local: writer-model" };
  const render = { listeningOk: true, wordsPerMinute: 150, demoShare: 0.8, smallestZoom: 0.98, hasCover: true, hasSubtitles: true };
  it("cannot pass before rendering, counts a second model only when it is not the writer, and adds up to 100", () => {
    const before = eduReview(base); expect(before.passed).toBe(false); expect(before.pending.join(" ")).toMatch(/rendering/); expect(before.mandatory).toEqual([]);
    const own = eduReview({ ...base, render, reviewer: { model: "local: writer-model", canRepeat: true, teachesOneThing: true, openingEarnsAttention: true, honestAboutLimits: true } });
    expect(own.reviewer).toBeNull(); expect(own.lines.find((l) => l.name === "A viewer could repeat the task")!.points).toBe(0); expect(own.score).toBe(89); expect(own.passed).toBe(true);
    const second = eduReview({ ...base, render, reviewer: { model: "local: other-model", canRepeat: true, teachesOneThing: true, openingEarnsAttention: true, honestAboutLimits: true } });
    expect(second.score).toBe(100); expect(second.reviewer).toBe("local: other-model"); expect(Object.values(second.parts).map((p) => p.of)).toEqual([25, 20, 20, 15, 10, 10]);
    expect(second.note).toMatch(/does not predict/);
  });
  it("refuses at any score: an absolute promise, a figure with no source, a step that was not recorded, narration that is not understood", () => {
    const say = (t: string) => ({ ...SCRIPT, result: { ...SCRIPT.result, say: t } });
    expect(eduReview({ ...base, render, script: say("It answers with no latency and zero exposure.") }).mandatory.join(" ")).toMatch(/absolute promise: "no latency"/);
    expect(eduReview({ ...base, render, script: say("It is 47% faster than the cloud.") }).mandatory.join(" ")).toMatch(/Figures with no source: 47/);
    expect(eduReview({ ...base, render, script: { ...SCRIPT, steps: [...SCRIPT.steps, { step: 77, say: "Open the settings.", chip: "Settings" }] } }).mandatory.join(" ")).toMatch(/not on the recording/);
    const deaf = eduReview({ ...base, render: { ...render, listeningOk: false } }); expect(deaf.mandatory.join(" ")).toMatch(/not understood/); expect(deaf.passed).toBe(false);
    expect(eduReview({ ...base, render, script: say("Offline AI guarantees GDPR compliance.") }).passed).toBe(false);
    expect(eduReview({ ...base, render, qcCritical: ["Invented customer"] }).mandatory.join(" ")).toMatch(/Factual check failed: Invented customer/);
  });
  it("knows the phrases the Founder rejected, in both languages", () => {
    for (const t of ["no latency", "zero exposure", "100% secure", "guaranteed", "nessuna latenza", "rischio zero", "completamente sicuro"]) expect(ABSOLUTES.test(`This is ${t} for you.`), t).toBe(true);
    expect(ABSOLUTES.test("The answer took about a minute on two cores.")).toBe(false);
    expect(PRIVACY_CLAIM.test("Local AI makes you GDPR compliant.")).toBe(true); expect(PRIVACY_CLAIM.test("La legge obbliga le aziende a usare l'IA locale.")).toBe(true);
    expect(PRIVACY_CLAIM.test("With a local model the document does not leave your computer; your duties under the GDPR stay the same.")).toBe(false);
  });
});

describe("statements about the law", () => {
  const CLAIM = legalClaimSchema.parse({ claim: "In intellectual professions AI may be used only for support activities, and the client is told about it.", kind: "enacted", source: "Gazzetta Ufficiale", url: "https://www.gazzettaufficiale.it/eli/id/2025/09/25/25G00143/sg", lawTitle: "Legge 23 settembre 2025, n. 132", article: "Art. 13", paragraph: "commi 1 e 2", published: "25 September 2025", applicableFrom: "10 October 2025", jurisdiction: "Italy", affects: "Members of intellectual professions", exceptions: "", lastVerified: "2026-12-23" });
  it("needs a stored source for every sentence about the law, and reads article numbers and amounts against it", () => {
    expect(legalCheck("Open the app and type your request.", [])).toMatchObject({ needed: false, verified: true });
    expect(legalCheck("Article 13 of Law 132/2025 says professionals must tell clients.", [])).toMatchObject({ needed: true, verified: false });
    expect(legalCheck("Article 13 of Law 132/2025 covers intellectual professions.", [CLAIM])).toMatchObject({ needed: true, verified: true });
    expect(legalCheck("Art. 13 della legge 132/2025 riguarda le professioni intellettuali.", [CLAIM]).verified).toBe(true);
    const fine = legalCheck("Under Law 132/2025 the fine is € 20.000 for professionals.", [CLAIM]); expect(fine.verified).toBe(false); expect(fine.unsupported[0]).toMatch(/20\.000/);
    expect(legalCheck("Article 22 of Law 132/2025 obliges every company.", [CLAIM]).verified).toBe(false);
  });
  it("turns an unsupported legal sentence into a critical check, and marks a supported one for a person's approval", () => {
    const bad = lessonChecks({ ok: true, checks: [] }, { text: "The law requires a fine of € 5.000.", legal: [], tutorial: null });
    expect(bad.ok).toBe(false); expect(bad.checks.find((k) => k.name === "Statements about the law")).toMatchObject({ level: "critical", ok: false });
    const good = lessonChecks({ ok: true, checks: [] }, { text: "Article 13 of Law 132/2025 covers intellectual professions.", legal: [CLAIM], tutorial: null });
    expect(good.ok).toBe(true); expect(good.legal).toMatchObject({ needed: true, verified: true }); expect(good.checks[0]!.detail).toMatch(/never published automatically/);
  });
});

describe("a recording with its log becomes a tutorial", () => {
  const a = autopilotSchema.parse({ pillars: ["Local LLMs"], slots: [{ platform: "tiktok", kind: "video" }, { platform: "instagram", kind: "video" }] });
  it("offers the tutorial format only to a piece whose recording has a log", () => {
    const got = allot(a, [{ id: "rec", shows: "screen recording of installing a local AI model", wide: false, log: LOG }], [], []);
    expect(got[0]).toMatchObject({ formats: ["video_tutorial"], clips: ["rec"] });
    expect(got[1]!.formats).not.toContain("video_tutorial");
    expect(allot(a, [{ id: "plain", shows: "screen recording of installing a local AI model", wide: false }], [], [])[0]!.formats).not.toContain("video_tutorial");
    expect(a.audiences.map((x) => x.id)).toEqual(["private", "freelancers", "business", "enthusiasts", "developers"]); expect(a.eduSeries).toHaveLength(11);
    expect(a.eduSeries.find((x) => x.name === "AI and Italian Law")!.legal).toBe(true);
  });
});
