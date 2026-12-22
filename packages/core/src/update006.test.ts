import { describe, expect, it } from "vitest";
import { kindFor, parseChannelFeed, rightsOf, sourceSchema, analysisLabel } from "./discovery";
import { allowed, costUsd, estimateUsd, priceOf, type Price } from "./routing";
import { briefSchema, checkBrief, editionClash, frameSimilarity, PRODUCTION_FORMATS } from "./director";

const now = new Date("2026-12-22T12:00:00Z"), days = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe("discovery keeps kinds apart", () => {
  it("never files history as a trend", () => {
    expect(kindFor("social", days(3), now)).toBe("social");
    expect(kindFor("social", days(31), now)).toBe("evergreen");
    expect(kindFor("social", null, now)).toBe("evergreen");
    expect(kindFor("news", days(400), now)).toBe("news");
  });
  it("reads a channel feed without working anything out", () => {
    const feed = `<feed><entry><yt:videoId>abc123DEF45</yt:videoId><title>How I &amp; you test</title><author><name>Some Creator</name></author><published>2026-12-20T10:00:00+00:00</published><media:group><media:description>About it</media:description><media:community><media:starRating count="12" average="5.00"/><media:statistics views="3400"/></media:community></media:group></entry><entry><yt:videoId>zzz</yt:videoId><title>bad id</title></entry></feed>`;
    const r = parseChannelFeed(feed, now);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ url: "https://www.youtube.com/watch?v=abc123DEF45", title: "How I & you test", creator: "Some Creator", kind: "competitor", rightsUse: "reference" });
    expect(r[0]!.figures).toEqual([{ name: "views", value: 3400, source: "YouTube channel feed", observedAt: now.toISOString() }, { name: "ratings", value: 12, source: "YouTube channel feed", observedAt: now.toISOString() }]);
  });
  it("keeps a figure absent when the source gives none", () => {
    expect(parseChannelFeed(`<entry><yt:videoId>abc123DEF45</yt:videoId><title>t</title><published>2026-12-20T10:00:00+00:00</published></entry>`, now)[0]!.figures).toEqual([]);
  });
  it("treats an unknown licence as link-and-learn only", () => {
    expect(rightsOf("MIT", "code").rightsUse).toBe("reuse");
    expect(rightsOf("AGPL-3.0", "code").rightsUse).toBe("reference");
    expect(rightsOf(null, "model").rightsUse).toBe("reference");
    expect(rightsOf("NOASSERTION", "code").rights).toMatch(/do not reuse/);
  });
  it("accepts only documented routes", () => {
    expect(sourceSchema.safeParse({ name: "HN", route: "hn:search:local llm" }).success).toBe(true);
    expect(sourceSchema.safeParse({ name: "Scrape", route: "tiktok:trending:ai" }).success).toBe(false);
    expect(sourceSchema.safeParse({ name: "Li", route: "linkedin:search:ai" }).success).toBe(false);
  });
  it("never calls a details-only reference analysed", () => {
    expect(analysisLabel(false)).toMatch(/not watched/);
    expect(analysisLabel(true)).toBe("File analysed");
  });
});

describe("routing keeps to the owner's limit", () => {
  const price: Price = { input: 0.000003, output: 0.000015, source: "test list" };
  const s = { routes: {}, providers: ["openrouter"], maxSpendUsd: 5, paidFallback: false };
  it("estimates the most an answer can cost and prices what was used", () => {
    expect(estimateUsd(price, 4000, 1000)).toBeCloseTo(0.018, 6);
    expect(costUsd(price, 900, 400)).toBeCloseTo(0.0087, 6);
  });
  it("lets a worker's model run without a budget and refuses paid models without one", () => {
    expect(allowed({ provider: "local", model: "m" }, { ...s, maxSpendUsd: 0 }, null, null, 0, false)).toBeNull();
    expect(allowed({ provider: "openrouter", model: "x/y" }, { ...s, maxSpendUsd: 0 }, price, 0.01, 0, false)).toMatch(/\$0/);
  });
  it("refuses a provider that was not approved, an unknown price and anything past the limit", () => {
    expect(allowed({ provider: "openai", model: "g" }, s, price, 0.01, 0, false)).toMatch(/not among/);
    expect(allowed({ provider: "openrouter", model: "x/y" }, s, null, null, 0, false)).toMatch(/price .* not known/);
    expect(allowed({ provider: "openrouter", model: "x/y" }, s, price, 0.02, 4.99, false)).toMatch(/pass the \$5\.00 limit/);
    expect(allowed({ provider: "openrouter", model: "x/y" }, s, price, 0, 5, false)).toMatch(/limit is used up/);
    expect(allowed({ provider: "openrouter", model: "x/y" }, s, price, 0.02, 1, false)).toBeNull();
  });
  it("does not move from a free model to a paid one unless the owner allowed it", () => {
    expect(allowed({ provider: "openrouter", model: "x/y" }, s, price, 0.02, 0, true)).toMatch(/switched off/);
    expect(allowed({ provider: "openrouter", model: "x/y" }, { ...s, paidFallback: true }, price, 0.02, 0, true)).toBeNull();
  });
  it("prices by the public list and says so when the provider's own price may differ", () => {
    const list = new Map<string, Price>([["x/y", price], ["openai/g", price]]);
    expect(priceOf({ provider: "openrouter", model: "x/y" }, list)?.source).toBe("test list");
    expect(priceOf({ provider: "openai", model: "g" }, list)?.source).toMatch(/may differ/);
    expect(priceOf({ provider: "openai", model: "unknown" }, list)).toBeNull();
    expect(priceOf({ provider: "local", model: "any" }, list)).toMatchObject({ input: 0, output: 0 });
  });
});

describe("the creative brief is checked by rules", () => {
  const ed = { en: { hook: "Three models, one question" }, it: { hook: "Tre modelli, una domanda" } };
  const base = { title: "Three model sizes on one machine", mix: "experiment", platform: "youtube", format: "split_experiment", references: ["r1"], observed: "People ask which small model fits a modest machine.", relevance: "Owners of ordinary computers want to know before downloading.", changed: "We run the test ourselves and show the recorded runs.", addedValue: "Measured speed and memory, with the answers side by side.", whyFollow: "Every test in the series is run for real and dated.", editions: ed };
  const ref = (kind: string, age: number, figures: unknown[] = [{ name: "points", value: 300, source: "s", observedAt: "x" }]) => ({ id: "r1", kind, title: "t", publishedAt: days(age), figures });
  const ev = [{ claim: "The smallest model wrote 28.8 tokens a second", value: "28.8 tokens/s", method: "llama.cpp, 2 threads, one run", measuredAt: "2026-12-22" }];
  it("holds an experiment that nobody ran", () => {
    const r = checkBrief(briefSchema.parse(base), [ref("evergreen", 100)], now);
    expect(r.state).toBe("held");
    expect(r.checks.find((c) => c.rule === "Experiment was run")).toMatchObject({ ok: false });
    expect(checkBrief(briefSchema.parse({ ...base, evidence: ev }), [ref("evergreen", 100)], now).state).toBe("ready");
  });
  it("holds a trend claim that rests on an old success or on an article", () => {
    const b = briefSchema.parse({ ...base, evidence: ev, claimsTrend: true });
    expect(checkBrief(b, [ref("evergreen", 100)], now).state).toBe("held");
    expect(checkBrief(b, [ref("news", 2)], now).state).toBe("held");
    expect(checkBrief(b, [ref("social", 40)], now).state).toBe("held");
    expect(checkBrief(b, [ref("social", 2, [])], now).state).toBe("held");
    expect(checkBrief(b, [ref("social", 2)], now).state).toBe("ready");
  });
  it("marks a piece NEEDS FOOTAGE instead of filling it with a background", () => {
    const r = checkBrief(briefSchema.parse({ ...base, mix: "tutorial", format: "app_tutorial" }), [ref("evergreen", 100)], now);
    expect(r.state).toBe("needs_footage");
    expect(r.checks.find((c) => c.rule === "Production format")!.detail).toMatch(/NEEDS FOOTAGE/);
    expect(checkBrief(briefSchema.parse({ ...base, mix: "tutorial", format: "app_tutorial", footage: ["Screen recording of the app, 40 s"] }), [ref("evergreen", 100)], now).state).toBe("ready");
  });
  it("says so when a format is not built", () => {
    expect(PRODUCTION_FORMATS.documentary.scenes).toHaveLength(0);
    expect(checkBrief(briefSchema.parse({ ...base, mix: "tutorial", format: "documentary", footage: ["x y"] }), [ref("evergreen", 100)], now).state).toBe("not_built");
  });
  it("holds a concept with one language or with the same hook twice", () => {
    expect(checkBrief(briefSchema.parse({ ...base, evidence: ev, editions: { en: ed.en } }), [ref("evergreen", 100)], now).state).toBe("held");
    expect(checkBrief(briefSchema.parse({ ...base, evidence: ev, editions: { en: ed.en, it: ed.en } }), [ref("evergreen", 100)], now).state).toBe("held");
  });
  it("holds an idea with no reference", () => {
    expect(checkBrief(briefSchema.parse({ ...base, evidence: ev, references: [] }), [], now).state).toBe("held");
  });
  it("keeps two editions of one idea away from the same audience", () => {
    const at = new Date("2026-12-24T09:00:00Z"), planned = [{ ideaId: "i1", accountId: "a1", language: "en", at }];
    expect(editionClash(planned, { ideaId: "i1", accountId: "a1", language: "it", at: new Date("2026-12-25T09:00:00Z") })).toMatch(/twice/);
    expect(editionClash(planned, { ideaId: "i1", accountId: "a2", language: "it", at })).toBeNull();
    expect(editionClash(planned, { ideaId: "i1", accountId: "a1", language: "it", at: new Date("2026-12-27T09:00:00Z") })).toBeNull();
    expect(editionClash(planned, { ideaId: "i2", accountId: "a1", language: "it", at })).toBeNull();
  });
  it("measures how alike two videos look", () => {
    const a = ["ffff0000ffff0000", "00ff00ff00ff00ff"], b = ["0000ffff0000ffff", "ff00ff00ff00ff00"];
    expect(frameSimilarity(a, a)).toBe(1);
    expect(frameSimilarity(a, b)).toBe(0);
    expect(frameSimilarity([], a)).toBe(0);
  });
});

import { ctaMisfit, titleCount } from "./qc";
describe("LinkedIn carousels and calls to action", () => {
  it("reads the number a title promises", () => {
    expect(titleCount("5 things that decide the price of a 3D configurator")).toBe(5);
    expect(titleCount("Automatizzare in otto passaggi")).toBe(8);
    expect(titleCount("What a 3D configurator costs")).toBeNull();
    expect(titleCount("Our plans for 2027")).toBeNull();
    expect(titleCount("A €500 website in 3 steps")).toBe(3);
  });
  it("refuses a call to action the format cannot do", () => {
    expect(ctaMisfit("linkedin", "pdf_carousel", "Link in bio for a quotation")).toMatch(/Link in bio/);
    expect(ctaMisfit("instagram", "reel", "Link in bio")).toBeNull();
    expect(ctaMisfit("linkedin", "text_post", "Swipe to see the five drivers")).toMatch(/no pages/);
    expect(ctaMisfit("linkedin", "pdf_carousel", "Swipe to see the five drivers")).toBeNull();
    expect(ctaMisfit("linkedin", "text_post", "Watch till the end")).toMatch(/not a video/);
    expect(ctaMisfit("x", "thread", "Download the PDF")).toMatch(/not one/);
    expect(ctaMisfit("instagram", "carousel", "Tap the link below")).toMatch(/cannot be tapped/);
    expect(ctaMisfit("linkedin", "pdf_carousel", "Write to us for a quotation")).toBeNull();
    expect(ctaMisfit("linkedin", "text_post", "")).toBeNull();
  });
});

describe("an endpoint of the owner's own", () => {
  it("is allowed once approved, with its cost left unknown, and never treated as free", () => {
    const s = { routes: {}, providers: ["custom"], maxSpendUsd: 5, paidFallback: false };
    expect(allowed({ provider: "custom", model: "m" }, s, null, null, 0, false)).toBeNull();
    expect(allowed({ provider: "custom", model: "m" }, { ...s, maxSpendUsd: 0 }, null, null, 0, false)).toMatch(/\$0/);
    expect(allowed({ provider: "custom", model: "m" }, { ...s, providers: [] }, null, null, 0, false)).toMatch(/not among/);
    expect(allowed({ provider: "custom", model: "m" }, s, null, null, 0, true)).toMatch(/switched off/);
    expect(allowed({ provider: "custom", model: "m" }, s, null, null, 5, false)).toMatch(/limit is used up/);
  });
});
