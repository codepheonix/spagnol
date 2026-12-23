import { describe, expect, it } from "vitest";
import { chooseMethod, METHOD_IDS, proposals, type Available } from "./production.js";
import { describeAnalysis, footageBrief } from "./understanding.js";
import { allowed } from "./routing.js";
import { allot, autopilotSchema, readLineup } from "./campaign.js";

const NONE: Available = { clips: 0, stockKey: false, generators: [], limitUsd: 0, model3d: false, gpuWorker: false };

describe("production router", () => {
  it("offers a method as ready only when what it needs is in hand, and says why not otherwise", () => {
    const p = Object.fromEntries(proposals(NONE).map((x) => [x.method, x]));
    expect(Object.keys(p).sort()).toEqual([...METHOD_IDS].sort());
    expect(p.motion_graphics!.state).toBe("ready");
    expect(p.uploaded_footage!.state).toBe("needs_asset"); expect(p.stock_footage!.state).toBe("needs_provider");
    expect(p.ai_video!.state).toBe("needs_provider"); expect(p.ai_video!.costUsd).toBeNull();
    expect(p.image_to_video!.state).toBe("not_built"); expect(p.blender_eevee!.state).toBe("not_built");
    expect(p.blender_cycles!.state).toBe("needs_asset");
    // A provider with a key but a $0 limit is not ready either.
    const g = proposals({ ...NONE, generators: [{ id: "runway", name: "Runway" }] }).find((x) => x.method === "ai_video")!;
    expect(g.state).toBe("needs_budget"); expect(g.why).toMatch(/\$0/);
    expect(proposals({ ...NONE, generators: [{ id: "runway", name: "Runway" }], limitUsd: 20 }).find((x) => x.method === "ai_video")!.state).toBe("ready");
  });
  it("never picks a paid method below Premium, uses the owner's recordings first, and falls back honestly from a Custom choice", () => {
    const rich: Available = { ...NONE, clips: 3, stockKey: true, generators: [{ id: "runway", name: "Runway" }], limitUsd: 20 };
    expect(chooseMethod("economy", rich, { clips: 0 }).method).toBe("stock_footage");
    expect(chooseMethod("balanced", rich, { clips: 0 }).method).toBe("stock_footage");
    expect(chooseMethod("premium", rich, { clips: 0 }).method).toBe("ai_video");
    expect(chooseMethod("premium", rich, { clips: 2 }).method).toBe("uploaded_footage");
    expect(chooseMethod("economy", NONE, { clips: 0 }).method).toBe("motion_graphics");
    const c = chooseMethod("custom", NONE, { clips: 0 }, "ai_video");
    expect(c.method).toBe("motion_graphics"); expect(c.why).toMatch(/cannot run now/);
    expect(c.alternatives.map((x) => x.method)).not.toContain("motion_graphics"); expect(c.alternatives).toHaveLength(METHOD_IDS.length - 1);
  });
});

describe("what the app measured in a video", () => {
  it("describes measurements only, and keeps ideas apart from them", () => {
    const a = { observed: { format: { seconds: 31.4, vertical: true }, editing: { shots: 9, averageShotSeconds: 3.5, cutsPer10s: 2.9, firstCutAt: 1.8 }, hook: { spoken: "This sofa does not exist yet.", onScreen: null }, speech: { wordsPerMinute: 148, speechShare: 0.8 } }, hypotheses: [{ hypothesis: "The first cut comes early.", basis: "first cut at 1.8 s", confidence: "low" }] };
    const d = describeAnalysis("Sofa preview", a)!;
    expect(d.measured).toBe("Sofa preview: 31 s, 9 shots, average shot 3.5 s, first cut at 1.8 s, 148 words a minute, opens by saying “This sofa does not exist yet.”.");
    expect(d.ideas).toEqual(["The first cut comes early. (first cut at 1.8 s; confidence low)"]);
    expect(describeAnalysis("Not analysed", null)).toBeNull(); expect(describeAnalysis("Empty", {})).toBeNull();
    const text = footageBrief([{ id: "1", title: "Sofa preview", rights: "owned", ...d }]);
    expect(text).toMatch(/measurements, not opinions/); expect(text).toMatch(/not proof of why a video did well/);
    expect(footageBrief([])).toBe("");
  });
});

describe("daily and per-piece limits", () => {
  const s = { routes: {}, providers: ["openrouter"], maxSpendUsd: 50, paidFallback: false, maxSpendDayUsd: 2, maxSpendPieceUsd: 0.5 }, price = { input: 0.000001, output: 0.000002, source: "test" }, m = { provider: "openrouter" as const, model: "x/y" };
  it("refuses an answer that would pass the day's or the piece's limit, and allows it below both", () => {
    expect(allowed(m, s, price, 0.01, { month: 3, day: 0.5, piece: 0.1 }, false)).toBeNull();
    expect(allowed(m, s, price, 0.01, { month: 3, day: 2, piece: 0 }, false)).toMatch(/Today's \$2.00 limit is used up/);
    expect(allowed(m, s, price, 0.2, { month: 3, day: 1.9, piece: 0 }, false)).toMatch(/daily limit/);
    expect(allowed(m, s, price, 0.01, { month: 3, day: 0.5, piece: 0.5 }, false)).toMatch(/This piece has used/);
    // The monthly limit still comes first, and a worker's own model is never limited.
    expect(allowed(m, s, price, 0.01, { month: 50, day: 0, piece: 0 }, false)).toMatch(/This month's/);
    expect(allowed({ provider: "local", model: "m" }, s, null, null, { month: 99, day: 99, piece: 99 }, false)).toBeNull();
    expect(allowed(m, { ...s, maxSpendDayUsd: 0, maxSpendPieceUsd: 0 }, price, 0.01, { month: 3, day: 40, piece: 9 }, false)).toBeNull();
  });
});

describe("reading the pieces an instruction asks for", () => {
  it("keeps each piece inside what its platform makes, and takes the languages from the owner's words", () => {
    const l = readLineup({ pieces: [{ platform: "instagram", kind: "text", about: "one Reel" }, { platform: "youtube", kind: "", about: "a Short" }, { platform: "linkedin", kind: "text", about: "a commercial post" }, { platform: "tiktok", kind: "design", about: "a tutorial" }], languages: ["en"] }, "One Reel, one Short and one LinkedIn commercial post. Produce English and Italian editions.");
    expect(l.pieces.map((p) => [p.platform, p.kind])).toEqual([["instagram", "video"], ["youtube", "video"], ["linkedin", "text"], ["tiktok", "video"]]);
    expect(l.languages).toEqual(["en", "it"]);
    expect(readLineup({ pieces: [{ platform: "x", kind: "text", about: "" }], languages: ["it"] }, "A thread about local models.").languages).toEqual(["it"]);
    expect(() => readLineup({ pieces: [], languages: ["it"] }, "x")).toThrow();
  });
});

describe("pieces named only by kind", () => {
  const a = autopilotSchema.parse({ pillars: ["Local LLMs", "Interactive 3D configurators", "Web development"], slots: [{ platform: "instagram", kind: "video" }, { platform: "tiktok", kind: "video" }, { platform: "linkedin", kind: "text" }] });
  const clip = (id: string, shows: string) => ({ id, shows, wide: false });
  it("offers a new recording to a video, never one already shown, and says so when a platform's own videos cannot be made", () => {
    const fresh = allot(a, [clip("new", "our 3D sofa changing from fabric to leather"), clip("old", "screen recording of the calculator")], [], [], new Set(["old"]));
    expect(fresh[0]!.clips).toEqual(["new"]); expect(fresh[0]!.formats.every((f) => f.startsWith("video_"))).toBe(true); expect(fresh[0]!.formats).toContain("video_demo"); expect(fresh[0]!.note).toBeNull();
    // TikTok is left with motion graphics: the only other recording was shown before.
    expect(fresh[1]!.clips).toEqual([]); expect(fresh[1]!.formats).toEqual(["video_explainer"]);
    expect(fresh[2]!.formats.every((f) => !f.startsWith("video_"))).toBe(true);
    // With no recording at all, Instagram still gets a video, of a format made without footage, and the piece says why.
    const none = allot(a, [], [], []);
    expect(none[0]!.formats).toEqual(["video_explainer"]); expect(none[0]!.note).toMatch(/need recordings/);
  });
  it("puts the pillars today's research speaks about first", () => {
    const hot = allot(a, [], [{ subject: "Web development" }], []);
    expect(hot[0]!.pillars[0]).toBe("Web development"); expect(hot[2]!.pillars[0]).toBe("Web development");
  });
});
