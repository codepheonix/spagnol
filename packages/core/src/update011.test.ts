/**
 * Update 011. Technical explanations drawn from data, three kinds of evidence kept apart, recordings framed for a phone,
 * and a finished video judged from what was measured on it.
 */
import { describe, expect, it } from "vitest";
import { dataShape, technicalBoard, technicalChecks, technicalContent, technicalShape, TECH_SCENES } from "./technical.js";
import { footagePlanSchema } from "./beats.js";
import { stepWords } from "./education.js";
import { lookChecks } from "./creative.js";

const MEASURED = ["Qwen2.5 0.5B (Q4_K_M) wrote 28.9 tokens a second on 2 CPU cores (median of 2 runs, 2026-12-22).", "Ministral 3 8B (IQ4_XS) wrote 2.65 tokens a second on 2 CPU cores (median of 2 runs, 2026-12-22)."];
const SOURCES = [{ title: "Hugging Face: Qwen/Qwen4-35B-A3B", url: "https://huggingface.co/Qwen/Qwen4-35B-A3B" }];
const bars = (rows: Array<[string, number]>, evidence: string, source = "our runs of 22 Dec 2026") => ({ beat: "tech_bars", say: "These are the speeds on two CPU cores.", data: { title: "Words per second", unit: "tokens/s", rows: rows.map(([label, value]) => ({ label, value })), source, evidence } });
const base = {
  title: "Why a big model can wake only a few parts", mode: "measured", hook: { say: "A model with billions of parameters can wake only a few of them for each word." },
  scenes: [
    { beat: "tech_card", say: "This is what the model's own page states.", data: { title: "What the page says", name: "Qwen/Qwen4-35B-A3B", rows: [{ k: "Licence", v: "Apache 2.0" }, { k: "Published", v: "3 December 2026" }], source: "Hugging Face, read 23 Dec 2026", evidence: "registry" } },
    { beat: "tech_moe", say: "A router picks a few experts for each token and the others stay idle.", data: { title: "Dense or a mixture of experts", experts: 8, active: 2, mode: "both" } },
    bars([["Qwen2.5 0.5B", 28.9], ["Ministral 3 8B", 2.65]], "measured"),
  ],
  close: { heading: "Less work, same memory", say: "A mixture of experts saves work per token, not memory.", limit: "Every expert must be loaded, even the idle ones." },
  outro: "Now you can explain why total size and active size differ.", next: "", caption: "Why total parameters and active parameters are two different numbers.", hashtags: ["#LocalAI", "#MoE", "#AIExplained"],
};

describe("a technical explanation is made of scenes that have what they need", () => {
  it("accepts a piece whose scenes carry their data, and refuses a figure with no source", () => {
    expect(technicalContent.safeParse(base).success).toBe(true);
    const noSource = { ...base, scenes: [base.scenes[0], base.scenes[1], { ...base.scenes[2], data: { ...(base.scenes[2]!.data as object), source: undefined } }] };
    expect(technicalContent.safeParse(noSource).success).toBe(false);
    const same = { ...base, scenes: [base.scenes[1], base.scenes[1], base.scenes[1]] }; expect(JSON.stringify(technicalContent.safeParse(same).error?.issues)).toMatch(/three different kinds/);
    expect(Object.keys(TECH_SCENES)).toHaveLength(10);
  });
  it("tells the model the catalogue and what is on file", () => {
    const r = technicalShape({ measured: MEASURED, registry: [], sources: SOURCES });
    expect(r.shape).toMatch(/tech_moe/); expect(r.shape).toMatch(/28\.9 tokens a second/); expect(r.shape).toMatch(/Do not name a winner/);
    expect(technicalShape({ measured: [], registry: [], sources: [] }).shape).toMatch(/the mode cannot be "measured"/);
  });
  it("becomes a storyboard the video engine accepts", () => {
    const plan = footagePlanSchema.parse(technicalBoard(technicalContent.parse(base), { language: "it", series: "Local AI Academy", brandUrl: "https://igerald.it/" }).variants[0]);
    expect(plan.technical).toBe(true); expect(plan.beats.map((b) => b.beat)).toEqual(["hook_kinetic", "tech_card", "tech_moe", "tech_bars", "card", "lesson_end"]);
    expect(plan.beats[3]!.data).toMatchObject({ evidence: "measured" }); expect(plan.voice).toBe("im_nicola");
    expect(() => footagePlanSchema.parse({ ...plan, beats: [...plan.beats.slice(0, 1), { beat: "kinetic", say: "words" }, ...plan.beats.slice(1)] })).toThrow(/technical scenes/);
  });
});

describe("three kinds of evidence, kept apart", () => {
  const check = (x: unknown, measured = MEASURED.join("\n")) => Object.fromEntries(technicalChecks(technicalContent.parse(x), { measured, sources: SOURCES }).map((c) => [c.name, c.ok]));
  it("passes a piece whose measured figures are on file as ours", () => { expect(Object.values(check(base)).every(Boolean)).toBe(true); });
  it("refuses a figure shown as ours that is not among our measurements", () => {
    expect(check({ ...base, scenes: [base.scenes[0], base.scenes[1], bars([["Qwen2.5 0.5B", 28.9], ["Some other model", 140]], "measured")] })["Our own measurements"]).toBe(false);
  });
  it("refuses published figures told as our experiment, and a mode that does not match what is shown", () => {
    const pub = { ...base, mode: "published", scenes: [base.scenes[0], base.scenes[1], { ...bars([["Model A", 71], ["Model B", 64]], "published", "Hugging Face leaderboard, Dec 2026"), say: "We tested both and these are our results." }] };
    const r = check(pub); expect(r["Published is not ours"]).toBe(false); expect(r["Evidence mode"]).toBe(true);
    expect(check({ ...base, mode: "architecture" })["Evidence mode"]).toBe(false);
    expect(check({ ...pub, scenes: [pub.scenes[0], pub.scenes[1], bars([["Model A", 71], ["Model B", 64]], "published", "a blog nobody cited")] })["Sources named on screen"]).toBe(false);
  });
  it("refuses a universal winner", () => {
    expect(check({ ...base, close: { ...base.close, say: "So this is clearly the best model for everyone." } })["No universal winner"]).toBe(false);
    expect(check({ ...base, close: { ...base.close, say: "The small one suits quick answers, the large one suits careful writing." } })["No universal winner"]).toBe(true);
  });
});

describe("recordings framed for a phone", () => {
  const step = (o: object) => ({ n: 1, t0: 0, t1: 2, label: "x", action: "show", ...o }) as never;
  it("sets large the exact words of a step, from the log and never from a reading of the picture", () => {
    expect(stepWords(step({ action: "type", text: "Explain what a local model is." }), "it")).toEqual({ label: "Scrivi questo", text: "Explain what a local model is.", code: true });
    expect(stepWords(step({ action: "key", key: "Return" }), "en")).toEqual({ label: "Press", text: "Enter", code: true });
    expect(stepWords(step({ action: "click", label: "Click “Download”" }), "en")).toEqual({ label: "Press", text: "Download" });
    expect(stepWords(step({ action: "show", label: "The answer appears", read: "noisy 0CR text" }), "en")).toBeNull();
  });
});

describe("a finished video is judged from what was measured on it", () => {
  const rules = { version: "look-1", smallWordPx: 20, maxSmallShare: 0.15, maxStillSeconds: 5, maxEmptyShare: 0.82, maxSilenceSeconds: 2.5 };
  it("fails the kind of video the owner rejected, with the figures", () => {
    // the measurements of the tutorial of 23 December, as look.py read them
    const c = lookChecks({ rules, measured: { wordsRead: 811, medianWordPx: 23, tenthPercentileWordPx: 14, smallWordShare: 0.47, mostlySmallAt: [0.5, 4.5], longestStillSeconds: 29, stillFrom: 7.5, emptyShare: 0.62, longestSilenceSeconds: 0 }, verdicts: { readable: false, moving: false, filled: true, paced: true } });
    expect(c.filter((x) => !x.ok).map((x) => x.name)).toEqual(["words readable on a phone", "the picture keeps moving"]); expect(c[0]!.detail).toMatch(/47% are too small/); expect(c[1]!.detail).toMatch(/29 s, from 7\.5 s/);
  });
  it("never passes a video nobody could look at", () => {
    expect(lookChecks({ error: "OpenCV is missing" })).toEqual([expect.objectContaining({ ok: false })]);
    expect(lookChecks({ rules, measured: { wordsRead: 0, medianWordPx: null, tenthPercentileWordPx: null, smallWordShare: null, longestStillSeconds: 1, emptyShare: 0.4, longestSilenceSeconds: 0 }, verdicts: { readable: null, moving: true, filled: true, paced: true } })[0]!.ok).toBe(false);
  });
});

import { editRefused, editRequest, EDITOR_ROLE } from "./language";
import { DIMENSIONS, evaluate, evaluationLine } from "./evaluation";
import { REJECT_REASONS } from "./memory";
import { MODEL_ROLES } from "./campaign";

describe("Update 011: language editor", () => {
  const original = JSON.stringify({ hook: "Il modello usa 3 miliardi di parametri per token.", caption: "Leggi https://example.org/card #MoE", hashtags: ["#MoE"] });
  it("uses a correction that changed only the language", () => {
    expect(editRefused(original, original.replace("usa", "attiva"))).toBeNull();
  });
  it("refuses a version that touched a number, a link or a hashtag, or changed nothing", () => {
    expect(editRefused(original, original)).toMatch(/nothing/);
    expect(editRefused(original, original.replace("3 miliardi", "4 miliardi"))).toMatch(/number/);
    expect(editRefused(original, original.replace("example.org/card", "example.org/other"))).toMatch(/link/);
    expect(editRefused(original, original.replace("usa", "attiva").replace(/#MoE/g, "#AI"))).toMatch(/hashtag/);
    expect(editRefused(original, original.replace("usa", "attiva e, come tutti sanno da anni, supera ogni altro modello sul mercato in ogni compito"))).toMatch(/length/);
  });
  it("has an editor for each language and tells it to change nothing but the language", () => {
    expect(EDITOR_ROLE).toEqual({ it: "italian_review", en: "english_review" });
    expect(editRequest("{}", "it").system).toMatch(/Italian copy editor[\s\S]*Do not add, remove or change any fact, number/);
  });
  it("offers the seven jobs the Founder chooses a model for", () => {
    for (const r of ["research", "strategy", "technical_analysis", "writing", "italian_review", "english_review", "fact_check"]) expect(MODEL_ROLES).toHaveProperty(r);
  });
});

describe("Update 011: evaluation in eleven parts", () => {
  it("judges each part from evidence and leaves unjudged what nothing measured", () => {
    const j = evaluate({ text: [{ name: "Facts in the sources", ok: true, detail: "" }], video: [], reviewer: null, sources: { all: 2, firm: 2 }, likeRejected: null });
    expect(j.map((x) => x.dimension)).toEqual([...DIMENSIONS]);
    expect(j.filter((x) => x.verdict === "not_judged").length).toBeGreaterThan(0);
    expect(j.find((x) => x.dimension === "Visual quality")!.verdict).toBe("not_judged");   // no video was measured
    expect(evaluationLine(j)).toMatch(/This is not your approval\.$/);
  });
  it("fails the picture when the measurements failed, and originality when it measures like a rejected example", () => {
    const j = evaluate({ text: [], video: [{ name: "words readable on a phone", ok: false, detail: "47% of words under 20 px" }, { name: "the picture keeps moving", ok: true }, { name: "the frame is used", ok: true }, { name: "no dead air", ok: true }], reviewer: null, sources: null, likeRejected: "typical word 23 px, as in the video you rejected" });
    expect(j.find((x) => x.dimension === "Mobile readability")!.verdict).toBe("failed");
    expect(j.find((x) => x.dimension === "Originality")!.verdict).toBe("failed");
  });
  it("lets a rejection name the picture", () => { for (const r of ["visual", "unreadable", "same_again"]) expect(REJECT_REASONS).toHaveProperty(r); });
});

import { ACTIVATION, INTEGRATION_STATES, integrationState } from "./integration-states";
import { DISCOVERY_PROVIDERS } from "./continuous";

describe("Update 011: the six integration states", () => {
  const at = new Date("2026-12-23T10:00:00Z");
  it("calls a source verified only when a real run returned results", () => {
    expect(integrationState({ state: "available", lastResults: 12, lastSuccess: at })).toBe("verified_with_real_data");
    expect(integrationState({ state: "available", lastResults: 0, lastSuccess: at })).toBe("implemented");   // it answered, with nothing
    expect(integrationState({ state: "not_run", lastResults: null, lastSuccess: null })).toBe("implemented");
    expect(integrationState({ state: "connected", lastResults: null, lastSuccess: null })).toBe("connected");
    expect(integrationState({ state: "connected", lastResults: 5, lastSuccess: at })).toBe("verified_with_real_data");
  });
  it("never upgrades a source that needs a key, an approval, or cannot be used", () => {
    expect(integrationState({ state: "credentials_required", lastResults: null, lastSuccess: null })).toBe("credentials_required");
    expect(integrationState({ state: "approval_required", lastResults: null, lastSuccess: null })).toBe("approval_required");
    expect(integrationState({ state: "unavailable", lastResults: 9, lastSuccess: at })).toBe("unavailable");
  });
  it("has the Founder's six states and steps for every source", () => {
    expect(Object.values(INTEGRATION_STATES).map((s) => s.label.toUpperCase())).toEqual(["IMPLEMENTED", "CREDENTIALS REQUIRED", "APPROVAL REQUIRED", "CONNECTED", "VERIFIED WITH REAL DATA", "UNAVAILABLE"]);
    for (const p of DISCOVERY_PROVIDERS) expect(ACTIVATION[p.id]?.steps.length, p.id).toBeGreaterThan(0);
  });
  it("says TikTok discovery cannot be used and Instagram and Reddit wait for an approval", () => {
    const by = Object.fromEntries(DISCOVERY_PROVIDERS.map((p) => [p.id, p.needs]));
    expect(by.tiktok).toBe("unavailable"); expect(by.tiktok_mcp).toBe("unavailable"); expect(by.instagram).toBe("approval"); expect(by.reddit).toBe("approval"); expect(by.youtube).toBe("credentials");
  });
});

describe("Update 011: answer shapes a local model server can build", () => {
  it("never asks for a string limit over 240 characters in the technical shape (the server's grammar stops at 256 levels)", () => {
    const { schema } = technicalShape({ measured: [], registry: [], sources: [] }), over: number[] = [];
    JSON.stringify(schema, (k, v) => { if (k === "maxLength" && typeof v === "number" && v > 240) over.push(v); return v; });
    expect(over).toEqual([]);
  });
});

describe("Update 011: number limits a model server cannot enforce are written as lists", () => {
  it("gives the experts of a mixture-of-experts scene as the numbers the scene can draw", () => {
    const d = dataShape("tech_moe") as { properties: Record<string, { enum?: number[] }> };
    expect(d.properties.experts!.enum).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]); expect(d.properties.active!.enum).toEqual([1, 2, 3, 4]);
  });
});
