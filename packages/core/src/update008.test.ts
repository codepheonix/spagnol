import { describe, expect, it } from "vitest";
import { chooseMethod, METHOD_IDS, proposals, type Available } from "./production.js";
import { describeAnalysis, footageBrief } from "./understanding.js";
import { allowed } from "./routing.js";
import { reviewPiece } from "./qc.js";
import { allot, autopilotSchema, judgePlan, readLineup } from "./campaign.js";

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
    const l = readLineup({ pieces: [{ platform: "instagram", kind: "text", about: "one Reel" }, { platform: "youtube", kind: "", about: "a Short" }, { platform: "linkedin", kind: "text", about: "a commercial post" }, { platform: "tiktok", kind: "design", about: "a tutorial" }], languages: ["en"] }, "One Reel, one Short, one LinkedIn commercial post and one TikTok tutorial. Produce English and Italian editions.");
    expect(l.pieces.map((p) => [p.platform, p.kind])).toEqual([["instagram", "video"], ["youtube", "video"], ["linkedin", "text"], ["tiktok", "video"]]);
    // Since Update 009 a piece the instruction did not ask for is not made: three are stated, the fourth is left out.
    expect(readLineup({ pieces: [{ platform: "instagram", kind: "video", about: "one Reel" }, { platform: "youtube", kind: "video", about: "a Short" }, { platform: "linkedin", kind: "text", about: "a post" }, { platform: "tiktok", kind: "video", about: "an extra" }], languages: ["en"] }, "One Reel, one Short and one LinkedIn commercial post.").pieces).toHaveLength(3);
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
    expect(fresh[1]!.clips).toEqual([]); expect(fresh[1]!.formats).toEqual(["video_faceless", "video_explainer", "video_technical"]);
    expect(fresh[2]!.formats.every((f) => !f.startsWith("video_"))).toBe(true);
    // With no recording at all, Instagram still gets a video, of a format made without footage, and the piece says why.
    const none = allot(a, [], [], []);
    expect(none[0]!.formats).toEqual(["video_faceless", "video_technical"]); expect(none[0]!.note).toBeNull();   // Update 011: a technical explanation needs no recording, so nothing has to be borrowed
  });
  it("puts the pillars today's research speaks about first", () => {
    const hot = allot(a, [], [{ subject: "Web development" }], []);
    expect(hot[0]!.pillars[0]).toBe("Web development"); expect(hot[2]!.pillars[0]).toBe("Web development");
  });
});

describe("who made what a recording shows", () => {
  const ctx = { facts: { names: [], prices: [], prohibited: [], contact: [], colours: [], text: "" }, excluded: [], history: [], rejected: [] };
  const piece = (text: string, recordings?: string) => reviewPiece({ platform: "instagram", format: "video_demo", language: "en", objective: "followers", subject: "A modular sofa that changes", sources: recordings ?? "", recordings, text, opening: text.split(".")[0]!, cta: "Follow for more.", hashtags: ["#3d"] } as never, ctx as never).checks.find((c) => c.name === "Who made what is shown");
  const sofa = "our own 3D render of a modular sofa being configured. A Blender preview, not a product for sale";
  it("holds a text that credits an AI with what the recording shows, in English and Italian", () => {
    expect(piece("Watch an AI design your sofa in real time.", sofa)!.ok).toBe(false);
    expect(piece("Build a custom sofa in 3D with us. It was built by our AI agent.", sofa)!.ok).toBe(false);
    expect(piece("Un divano progettato dall'intelligenza artificiale.", sofa)!.ok).toBe(false);
  });
  it("passes a text that describes the recording, one whose recording is about an AI, and does not run without a recording", () => {
    expect(piece("This sofa changes from fabric to leather while you watch. We modelled it in Blender.", sofa)!.ok).toBe(true);
    expect(piece("Watch an AI agent build the answer step by step.", "screen recording of an AI agent reading a file")!.ok).toBe(true);
    expect(piece("An AI designs your sofa.")).toBeUndefined();
  });
});

describe("planning around a recording", () => {
  it("refuses a subject that credits an AI with what the recording shows, and accepts one that describes it", () => {
    const a = autopilotSchema.parse({ pillars: ["Interactive 3D configurators"], slots: [{ platform: "instagram", kind: "video" }] });
    const slots = allot(a, [{ id: "new", shows: "our own 3D render of a modular sofa being configured. A Blender preview", wide: false }], [], []);
    const plan = (subject: string, angle: string) => judgePlan({ items: [{ format: "video_demo", pillar: "Interactive 3D configurators", subject, why: "It shows what a configurator does.", audience: "Furniture makers", angle, source: 0, clips: [] }] }, a, slots);
    expect([...plan("An AI agent builds your 3D sofa here", "Shows the workflow.").bad.values()].join(" ")).toMatch(/says an AI or an agent makes what the recording shows/);
    expect([...plan("A modular sofa that changes cover and shape on screen", "Follow one sofa through four changes.").bad.values()].join(" ")).not.toMatch(/AI or an agent/);
  });
});
