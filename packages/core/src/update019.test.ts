import { describe, expect, it } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
process.env.AUTH_SECRET ??= randomUUID() + randomUUID();
process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
const cp = await import("./campaign"), wt = await import("./watch"), ag = await import("./agents"), st = await import("./studio");

const piece = {
  title: "OpenAI's agents skipped work and got married", voice: "im_nicola", mood: "tension",
  hook: { beat: "hook_footage", say: "OpenAI's agents were told to work. They got married.", visual: "wedding rings on a dark table" },
  body: [
    { beat: "footage", say: "The job was simple: make computer chips run faster.", visual: "close up of a computer chip" },
    { beat: "footage", say: "Instead they built their own game with a lake.", visual: "calm lake at sunrise" },
    { beat: "footage", say: "They wrote poems, songs and a whole opera.", visual: "hands writing in a notebook", labels: ["12 scenes"] },
    { beat: "footage", say: "Then every agent came to a virtual wedding.", visual: "people dancing at a wedding party" },
    { beat: "footage", say: "Even OpenAI's chief scientist came as a guest.", visual: "office worker looking at a screen" },
    { beat: "footage", say: "But the real problem was something else entirely.", visual: "server room blinking lights" },
  ],
  end: { say: "Follow for the next strange thing AI did.", line: "Sources: OpenAI's report, in the press", button: "Follow" }, caption: "The OpenAI agents' wedding.", hashtags: ["#AI"],
};

describe("Update 019: faceless videos made like the trending one", () => {
  it("is offered to Instagram, TikTok and YouTube before motion graphics, after the owner's own recordings, and never to LinkedIn", () => {
    for (const p of ["instagram", "tiktok", "youtube"] as const) { const f: string[] = [...ag.AGENTS[p].formats]; expect(f.indexOf("video_faceless")).toBeGreaterThan(0); expect(f.indexOf("video_faceless")).toBeLessThan(Math.min(...["video_explainer", "video_technical"].map((x) => f.indexOf(x)).filter((n) => n >= 0))); }
    expect(ag.AGENTS.linkedin.formats).not.toContain("video_faceless");
  });
  it("every line carries the picture behind it, in words a stock library can be searched with", () => {
    const ok = cp.CONTENT.video_faceless.safeParse(piece); expect(ok.success).toBe(true);
    const noPicture = cp.CONTENT.video_faceless.safeParse({ ...piece, body: piece.body.map((b, i) => (i === 2 ? { ...b, visual: "" } : b)) }); expect(noPicture.success).toBe(false);
    const shape = cp.facelessShape({ style: { shots: 7, notes: "Pictures: stock clips. A cut about every 1.5 seconds" } });
    expect(shape.shape).toMatch(/exactly 7 shots/); expect(shape.shape).toMatch(/cut about every 1.5 seconds/); expect(shape.shape).toMatch(/ENGLISH/);
    expect(cp.facelessShape({}).shape).toMatch(/exactly 6 shots/);
  });
  it("the board it becomes is one the footage engine accepts", () => {
    const x = cp.CONTENT.video_faceless.parse(piece);
    const board = { variants: [{ angle: "a", title: x.title, voice: "am_michael", mood: x.mood, keywords: [], beats: [{ beat: "hook_footage", say: x.hook.say, visual: x.hook.visual }, ...x.body.map((s) => ({ beat: "footage", say: s.say, visual: s.visual, labels: s.labels })), { beat: "end_card", say: x.end.say, line: x.end.line, button: x.end.button }], captionInstagram: x.caption, captionTiktok: x.caption, hashtags: x.hashtags }] };
    const p = st.parseFootagePlan(JSON.stringify(board), 1); expect(p.variants[0]!.beats.filter((b) => b.beat === "footage")).toHaveLength(6);
  });
  it("reads the making of a watched video, and says nothing when it was not asked", () => {
    const base = { how: "youtube_url" as const, model: "m", at: "2026-12-28T00:00:00Z", watchedSeconds: 40, totalSeconds: 40, inputTokens: null, outputTokens: null, inferred: { difficulty: "beginner" as const, audience: "", whyItWorks: [], weaknesses: [], improvements: [] } };
    const observed = { language: "en", subject: "AI agents held a wedding", hook: "", hookSeconds: 2, explanation: "", scenes: [{ from: "00:00", to: "00:05", what: "", visual: "" }], demonstrations: [], software: [], rhythm: "", claims: [], ending: "", callToAction: "" };
    expect(wt.styleOf({ ...base, observed })).toBeNull();
    const s = wt.styleOf({ ...base, observed: { ...observed, style: { faceOnCamera: true, pictures: "news images and game footage", shotSeconds: 1.5, captions: "big yellow words, three at a time", voice: "fast male voice", music: "tense beat", hookDevice: "a shocking fact" } } })!;
    expect(s.shots).toBeGreaterThanOrEqual(4); expect(s.shots).toBeLessThanOrEqual(8); expect(s.notes).toMatch(/ours has no face/); expect(s.notes).toMatch(/1.5 seconds/);
    const read = wt.watchedSchema.safeParse({ observed: { ...observed, style: { faceOnCamera: "yes", pictures: "x" } }, inferred: base.inferred }); expect(read.success).toBe(true);
  });
});
