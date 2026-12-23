import { describe, expect, it } from "vitest";
import { ABSOLUTES, PRIVACY_CLAIM, absolutePromise, groundLesson, tidyTutorial, pruneUnsupported, settleTutorial, unnamedButtons, teachingVoice, strayClaims, strayFigures, strayInstructions, strayQuotes, checkLesson, demoLogSchema, eduReview, legalCheck, legalClaimSchema, lessonRequest, stepsBrief, tutorialBoard, tutorialContent, tutorialShape, tutorialText, type Lesson } from "./education.js";
import { allot, autopilotSchema, lessonChecks, readLineup, statedPieces } from "./campaign.js";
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
    const brief = stepsBrief(LOG); expect(brief).toContain("Jan 0.8.8"); expect(brief).toContain("2. [the viewer does this] Click “Let's start”"); expect(brief).toContain("3 tokens/sec");
    const q = lessonRequest({ subject: "Install a local AI", platform: "tiktok", log: LOG, audiences: [{ id: "private", name: "Private individuals", topics: ["Offline AI"] }], series: [{ name: "Local AI Academy", audiences: [], about: "" }], episodes: [], business: "" });
    expect(JSON.stringify(q.schema)).toContain('"enum":[1,2,3,4,5,6]'); expect(q.system).toMatch(/ONLY actions/);
    expect(Object.keys((tutorialShape(LOG, LESSON).schema as { properties: { steps: { properties: object } } }).properties.steps.properties)).toEqual(["s2", "s3", "s5"]);
  });
});

describe("a plan and a script stand on the recording, not on what a model remembers", () => {
  it("refuses a plan that stops before the viewer's last actions", () => {
    // found in the third real run: seven steps chosen, none of them typing or sending the question
    expect(checkLesson({ ...LESSON, actions: [{ step: 1, text: "" }, { step: 2, text: "" }] }, LOG, KNOWN).join(" ")).toMatch(/stop at step 2, and the viewer still has things to do until step 5/);
    expect(checkLesson({ ...LESSON, actions: [{ step: 2, text: "" }, { step: 3, text: "" }, { step: 6, text: "" }] }, LOG, KNOWN).join(" ")).toMatch(/something being typed \(step 5\)/);
    expect(checkLesson(LESSON, LOG, KNOWN)).toEqual([]);
  });
  it("words the actions with the recorder's labels, whatever the model wrote", () => {
    const g = groundLesson({ ...LESSON, actions: [{ step: 2, text: "Open a terminal and run sudo apt install jan-desktop" }, { step: 3, text: "Restart the computer" }] }, LOG);
    expect(g.actions).toEqual([{ step: 2, text: "Click “Let's start”" }, { step: 3, text: "Click “Download”" }]);
  });
  it("refuses a plan whose own sentences carry a figure, a quoted text or an instruction the recording does not have", () => {
    // found in the first real run: the model planned "sudo apt install", a restart, "~8 minutes" and a text nobody typed
    const bad = checkLesson({ ...LESSON, problem: "You have Ubuntu 24.04 and a terminal but no idea how to start.", objective: "Get a reply within 8 minutes, 45 seconds from first launch.", takeaway: "Type ‘hello there’ and press Enter." }, LOG, KNOWN).join(" ");
    expect(bad).toMatch(/figures are not on the recording: 24\.04, 45/); expect(bad).toMatch(/instructions the recording does not show \(terminal\)/); expect(bad).toMatch(/quoted names or texts are not on the recording/);
  });
  it("takes what the viewer needs, sees and checks, the limits and what was not recorded from the log, never from the model", () => {
    const log = { ...LOG, limits: ["On 2 cores the answer came at 3 tokens a second."], needs: ["8 GB of memory"], untested: ["The Windows installer was not recorded."] };
    const g = groundLesson({ ...LESSON, prerequisites: ["Ubuntu 24.04 with a terminal"], expectedResult: "A reply within 8 minutes.", verification: "It responds immediately.", limitations: ["None, it is perfect."], untested: [] }, log);
    expect(g).toMatchObject({ prerequisites: ["8 GB of memory"], expectedResult: "The model writes its answer on this computer", limitations: ["On 2 cores the answer came at 3 tokens a second."], untested: ["The Windows installer was not recorded."] });
    expect(g.verification).toBe("The screen shows what the recording ends on: the model writes its answer on this computer.");
    expect(groundLesson(LESSON, { ...LOG, checks: [{ label: "Total", want: "2.244,80", got: "2.244,80", ok: true }, { label: "Date", want: "12/11/2026", got: "21/11/2026", ok: false }] }).verification).toMatch(/1 of 2 correct/);
    expect(checkLesson(g, log, KNOWN)).toEqual([]);
  });
  it("refuses claims the recording does not show, and does not take a step number for a figure", () => {
    // found in the second real run: "in 10 minutes or less", "no internet connection needed", "responds immediately"
    const bad = checkLesson({ ...LESSON, objective: "Set up your first local AI model in 45 minutes or less.", takeaway: "A working chat with no internet connection needed after setup.", problem: "You want a local AI that responds immediately to your message." }, LOG, KNOWN).join(" ");
    expect(bad).toMatch(/figures are not on the recording: 45/); expect(bad).toMatch(/works without the internet/); expect(bad).toMatch(/answers come at once/);
    expect(strayFigures("The download took over 10 minutes.", "The model downloads (110 s), 2.8 GB")).toEqual(["10"]);   // "10" is not "110"
    expect(strayClaims("Your PC is slow or offline, so you cannot use cloud AI.", "Jan 0.8.8")).toEqual([]);   // describes the viewer, claims nothing
    expect(strayClaims("It works offline.", "Step: the network is cut; Jan still answers offline")).toEqual([]);
    expect(strayClaims("Use AI without sending data or relying on the internet.", "Jan 0.8.8")).toEqual(["that it works without the internet"]);
  });
  it("finds figures, quoted names and instructions that have no ground", () => {
    const ground = "Jan 0.8.8 on Linux. 2. Click “Let's start”. 3. Click “Download” (2.8 GB). 3 tokens/sec";
    expect(strayFigures("It needs 2.8 GB and 16 GB of memory, version 0.8.8.", ground)).toEqual(["16"]);
    expect(strayQuotes("Click “Download”, then 'Settings' and \"Let's start\".", ground)).toEqual(["settings"]);
    expect(strayQuotes("It's the model's first answer; don't close it.", ground)).toEqual([]);   // apostrophes are not quotation marks
    expect(strayInstructions("Open a terminal and run sudo apt install jan. Then restart.", ground)).toEqual(["terminal", "sudo", "apt", "restart"]);
    expect(strayInstructions("The Windows installer (.exe) is not shown in this recording.", ground)).toEqual([]);
    expect(strayInstructions("Su Windows l'installazione con il file .exe non è mostrata qui.", ground)).toEqual([]);
  });
  it("refuses a script that names a button or gives a command the recording does not show, at any score", () => {
    const base = { lesson: LESSON, log: LOG, language: "en" as const, qcCritical: [], sources: [], writer: "w" };
    const r1 = eduReview({ ...base, script: { ...SCRIPT, steps: [{ step: 2, say: "Open the “Settings” menu first.", chip: "Open “Settings”" }, ...SCRIPT.steps.slice(1)] } });
    expect(r1.mandatory.join(" ")).toMatch(/names a control or text the recording does not show \("settings"\)/);
    const r2 = eduReview({ ...base, script: { ...SCRIPT, context: { say: "First run sudo apt install jan in a terminal." } } });
    expect(r2.mandatory.join(" ")).toMatch(/tells the viewer to do something the recording does not show \(sudo, apt, terminal\)/);
    expect(eduReview({ ...base, script: SCRIPT }).mandatory).toEqual([]);
    // a figure the plan invented is not a source for the script
    expect(eduReview({ ...base, lesson: { ...LESSON, expectedResult: "Ready in 8 minutes, 45 seconds." }, script: { ...SCRIPT, result: { say: "It is ready in 45 seconds.", step: 6 } } }).mandatory.join(" ")).toMatch(/Figures with no source: 45/);
  });
});

describe("the script's steps are given, not chosen", () => {
  // found in the sixth real run: lines out of order, on the wrong steps, and "works offline after setup" twice
  const draft = { title: "run AI locally", opening: { say: "This answer was written on this computer." }, context: { say: "Here is how to set it up. It also works without an internet connection after setup." },
    steps: { s5: { say: "Type your request in the message box.", chip: "Type a request" }, s2: { say: "Click “Let's start” to begin.", chip: "Click “Let's start”" }, s3: { say: "Click “Download” to get the model, a 2.8 GB file.", chip: "Click “Download”" } },
    result: { say: "The model writes its answer here. You now have a tool that works offline after setup." }, limitation: { heading: "Slow on small computers", say: "On 2 cores this took about a minute." }, closing: { say: "Follow for the next lesson.", next: "Choosing a model" }, caption: "A local model, step by step. #LocalAI #OfflineTools", hashtags: ["#LocalAI", "#OfflineTools"] };
  it("asks for one line under each given step, and reads them back in the recorded order", () => {
    const shape = tutorialShape(LOG, LESSON); expect(JSON.stringify(shape.schema)).toContain('"s2"'); expect(JSON.stringify(shape.schema)).not.toContain('"enum":[2,3,5]');
    expect(shape.shape).toContain("s3 = Click “Download”"); expect((shape.schema as { properties: { steps: { required: string[] } } }).properties.steps.required).toEqual(["s2", "s3", "s5"]);
    const x = settleTutorial(tutorialContent.parse(draft), LOG);
    expect(x.steps.map((k) => k.step)).toEqual([2, 3, 5]); expect(x.title).toBe("Run AI locally"); expect(x.opening.step).toBe(6); expect(x.result.step).toBe(6); expect(x.caption).toBe("A local model, step by step.");
  });
  it("takes out sentences the recording does not support, and says which", () => {
    const { script, removed } = pruneUnsupported(settleTutorial(tutorialContent.parse(draft), LOG), LOG);
    expect(script.context.say).toBe("Here is how to set it up."); expect(script.result.say).toBe("The model writes its answer here."); expect(script.hashtags).toEqual(["#LocalAI"]);
    expect(removed).toEqual(["#OfflineTools", "It also works without an internet connection after setup.", "You now have a tool that works offline after setup."].sort((a, b) => removed.indexOf(a) - removed.indexOf(b)));
    expect(eduReview({ lesson: LESSON, log: LOG, language: "en", qcCritical: [], sources: [], writer: "w", script }).mandatory).toEqual([]);
    // a field made only of an unsupported claim is left for the check to refuse: nothing is invented to fill it
    const only = pruneUnsupported({ ...script, context: { say: "It works offline." } }, LOG); expect(only.script.context.say).toBe("It works offline."); expect(eduReview({ lesson: LESSON, log: LOG, language: "en", qcCritical: [], sources: [], writer: "w", script: only.script }).mandatory.join(" ")).toMatch(/works without the internet/);
  });
  it("tidies what changes no meaning: a sentence cut off by its limit, a stray letter of another script, trailing dots", () => {
    // found in the first Italian edition: "…per il download ma保"
    const x = settleTutorial(tutorialContent.parse({ ...draft, context: { say: "Puoi installare un modello sul tuo PC. Questo metodo richiede spazio e tempo per il download ma保" }, steps: { ...draft.steps, s5: { say: "Scrivi la richiesta…", chip: "Scrivi la richiesta..." } } }), LOG);
    const it = tidyTutorial(x, LOG, "it"), en = tidyTutorial(x, LOG, "en");
    expect(it.context.say).toBe("Puoi installare un modello sul tuo PC."); expect(it.steps[2]).toMatchObject({ say: "Scrivi la richiesta.", chip: "Scrivi la richiesta" });
    expect(en.steps[0]!.chip).toBe("Click “Let's start”"); expect(it.steps[0]!.chip).toBe("Click “Let's start”");   // the draft's own chip here; a short English label replaces it only in English
    expect(JSON.stringify(tidyTutorial(it, LOG, "it"))).toBe(JSON.stringify(it));   // doing it twice changes nothing
  });
  it("refuses a line that does not name the button its step clicks", () => {
    const x = settleTutorial(tutorialContent.parse({ ...draft, steps: { ...draft.steps, s3: { say: "Now get the model.", chip: "Get the model" } } }), LOG);
    expect(unnamedButtons(x, LOG)).toEqual(["the line for step 3 does not name “Download”"]);
    expect(eduReview({ lesson: LESSON, log: LOG, language: "en", qcCritical: [], sources: [], writer: "w", script: x }).mandatory.join(" ")).toMatch(/does not name “Download”/);
  });
});

describe("a lesson is taught, not performed", () => {
  it("finds hype, shouting, markdown and placeholders, and passes a calm script", () => {
    // from the second real run
    const got = teachingVoice("Wait for it… Jan pops up like a magic trick. **BOOM**, the setup begins! ‘Dear [Supplier’s Name], hello’");
    expect(got).toEqual(expect.arrayContaining(['"wait for it"', '"magic"', '"boom"', "1 exclamation mark", "markdown marks (asterisks or headings)", "trailing dots"])); expect(got.join(" ")).toMatch(/placeholder in brackets/);
    expect(teachingVoice(tutorialText(SCRIPT).text)).toEqual([]);
    const held = lessonChecks({ ok: true, checks: [] }, { text: "Guess what? It works!", legal: [], tutorial: { script: SCRIPT, log: LOG, lesson: LESSON, sources: [], language: "en", writer: "w" } });
    expect(held.ok).toBe(false); expect(held.checks.find((k) => k.name === "Teaching voice")).toMatchObject({ level: "critical", ok: false });
  });
});

describe("the storyboard of a tutorial comes from the log", () => {
  it("places every scene on the step's own seconds and place, opens on the result and ends with the next lesson", () => {
    const v = tutorialBoard(SCRIPT, LOG, { clipId: "clip1", language: "en", series: "Local AI Academy", brandUrl: "https://igerald.it/" }).variants[0]!, plan = footagePlanSchema.parse(v);
    expect(plan.lesson).toBe(true); expect(plan.beats.map((b) => b.beat)).toEqual(["demo", "demo", "demo", "demo", "demo", "demo", "card", "lesson_end"]);
    expect(plan.beats[0]).toMatchObject({ title: SCRIPT.title, focus: null, from: 196.8, to: 200.15 });                 // the last seconds of the result
    // Update 011: a click is shown from a second before it to a second and a half after, with the exact words to press set large.
    expect(plan.beats[2]).toMatchObject({ chip: "Click “Let's start”", n: "1", from: 5.6, to: 8.2, focus: [184, 896, 656, 90], clicks: [{ at: 6.6, x: 512, y: 941 }], action: "click", read: { label: "Press", text: "Let's start" } });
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
    for (const t of ["no latency", "zero exposure", "100% secure", "guaranteed", "nessuna latenza", "rischio zero", "completamente sicuro", "senza latenze", "elaborazioni istantanee", "loads instantly"]) expect(ABSOLUTES.test(`This is ${t} for you.`), t).toBe(true);
    expect(ABSOLUTES.test("The answer took about a minute on two cores.")).toBe(false);
    // found in the fourth real run: an honest limit was refused because it contained the word "guarantee"
    expect(absolutePromise("Slow on weak CPUs; no guarantee of response quality or speed.")).toBeNull(); expect(absolutePromise("La velocità non è garantita.")).toBeNull();
    expect(absolutePromise("Results are guaranteed.")).toBe("guaranteed"); expect(absolutePromise("There is no cloud and no latency.")).toBe("no latency");
    expect(PRIVACY_CLAIM.test("Local AI makes you GDPR compliant.")).toBe(true); expect(PRIVACY_CLAIM.test("La legge obbliga le aziende a usare l'IA locale.")).toBe(true);
    expect(PRIVACY_CLAIM.test("With a local model the document does not leave your computer; your duties under the GDPR stay the same.")).toBe(false);
  });
});

describe("statements about the law", () => {
  const CLAIM = legalClaimSchema.parse({ claim: "In intellectual professions AI may be used only for support activities, and the client is told about it.", kind: "enacted", source: "Gazzetta Ufficiale", url: "https://www.gazzettaufficiale.it/eli/id/2025/09/25/25G00143/sg", lawTitle: "Legge 23 settembre 2025, n. 132", article: "Art. 13", paragraph: "commi 1 e 2", published: "25 September 2025", applicableFrom: "10 October 2025", jurisdiction: "Italy", affects: "Members of intellectual professions", exceptions: "", lastVerified: "2026-12-23" });
  it("needs a stored source for every sentence about the law, and reads article numbers and amounts against it", () => {
    expect(legalCheck("Open the app and type your request.", [])).toMatchObject({ needed: false, verified: true });
    // found in the first Italian edition: "Alla fine vedrai…" (at the end you will see) was taken for a fine
    for (const t of ["Alla fine vedrai il PC generare una email.", "Il modello legge il file e risponde.", "Write an article about your results.", "It works fine on this computer."]) expect(legalCheck(t, []).needed, t).toBe(false);
    for (const t of ["Per legge il professionista informa il cliente.", "L'art. 13 della legge 132/2025 riguarda i professionisti.", "The fine of € 500 applies.", "È un obbligo per i professionisti."]) expect(legalCheck(t, []).needed, t).toBe(true);
    expect(legalCheck("Article 13 of Law 132/2025 says professionals must tell clients.", [])).toMatchObject({ needed: true, verified: false });
    expect(legalCheck("Article 13 of Law 132/2025 covers intellectual professions.", [CLAIM])).toMatchObject({ needed: true, verified: true });
    expect(legalCheck("Art. 13 della legge 132/2025 riguarda le professioni intellettuali.", [CLAIM]).verified).toBe(true);
    expect(legalCheck("Law 132 of 23 September 2025 came into force on 10/10/2025. Article 13 covers intellectual professions.", [CLAIM])).toMatchObject({ needed: true, verified: true });   // a date is not a law number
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

describe("the number of pieces is the owner's", () => {
  it("reads a stated count and drops what the model added", () => {
    expect(statedPieces("Make one TikTok tutorial video: how to install a local AI model. English and Italian editions.")).toBe(1);
    expect(statedPieces("Two LinkedIn posts and a carousel for Instagram.")).toBe(3);
    expect(statedPieces("Crea un video per TikTok e due post per LinkedIn.")).toBe(3);
    expect(statedPieces("Manage my social media this week.")).toBeNull();
    const l = readLineup({ pieces: [{ platform: "tiktok", kind: "video", about: "tutorial on installing a local model" }, { platform: "tiktok", kind: "text", about: "short script for the video" }], languages: ["en", "it"] }, "Make one TikTok tutorial video. English and Italian editions.");
    expect(l.pieces).toHaveLength(1); expect(l.languages).toEqual(["en", "it"]);
    expect(readLineup({ pieces: [{ platform: "tiktok", kind: "video", about: "a" }, { platform: "linkedin", kind: "text", about: "b" }], languages: ["en"] }, "Manage my social media this week, in English.").pieces).toHaveLength(2);
  });
});
