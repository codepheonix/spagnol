/**
 * Update 011. Technical explanations drawn from data, three kinds of evidence kept apart, recordings framed for a phone,
 * and a finished video judged from what was measured on it.
 */
import { describe, expect, it } from "vitest";
import { technicalBoard, technicalChecks, technicalContent, technicalShape, TECH_SCENES } from "./technical.js";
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
