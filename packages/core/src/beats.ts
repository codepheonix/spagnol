/**
 * The footage engine's vocabulary. A plan is a list of beats; each beat is a moving scene the local
 * worker can really film (packages/creative/src/presets.mjs holds the matching scene for each name,
 * and a test keeps the two lists equal). The AI chooses beats and writes words, never pixels.
 */
import { z } from "zod";

export const BEATS = {
  hook_old_site: "Opening. Big hook text over a dated website on a laptop.",
  hook_search: "Opening. Big hook text over a phone where a customer types a search.",
  hook_night: "Opening. Big hook text over a dark phone at night.",
  old_site_tour: "Laptop tour of a dated demo website; up to 3 labels circle its problems.",
  old_site_phone: "The dated site on a phone: pinch-zoom, unreadable text. One label.",
  search: "Phone search results; the customer taps the first one.",
  slow_site: "The dated site loads slowly on a phone, then confuses. One label.",
  competitor: "The customer goes back and books with a competitor in a few taps. One label.",
  transform_laptop: "A scanning line turns the dated site into a modern one on a laptop.",
  transform_phone: "The same transformation on a phone.",
  new_site_tour: "Laptop tour of the modern demo site; up to 3 green labels.",
  phone_booking: "The modern site on a phone: scroll, tap, pick a time, request sent.",
  my_site_tour: "Real recording of the workspace's own website on a laptop, scrolling. It is our good example: never use it while talking about a problem or a slow site. Only if the workspace has a website.",
  my_site_phone: "Real recording of the workspace's own website on a phone, scrolling. It is our good example: never use it while talking about a problem. Only if the workspace has a website.",
  night_enquiry: "23:47, a phone lights up with a new enquiry. chat[0] is the message.",
  chat: "An automatic assistant answers in a chat and offers two times. Uses chat (4 to 6 short messages, customer first, alternating).",
  calendar: "The appointment flies into the week calendar.",
  dashboard: "A dashboard counts enquiries and appointments (labelled as demonstration data).",
  morning: "Morning: the laptop opens on an overnight summary; labels are its lines (up to 3).",
  hook_kinetic: "Opening. Big hook text alone on the stage, no device and no footage.",
  kinetic: "Big animated words, one line at a time. labels = the 1 to 3 short lines shown.",
  diagram: "Boxes joined by arrows, built one by one. labels = the 2 to 4 boxes, in order.",
  hook_footage: "Opening. Big hook text over real filmed footage. Needs visual.",
  footage: "Real filmed footage, full screen. Needs visual. Up to 2 labels.",
  footage_phone: "Real footage or a screen recording playing on a phone held upright. Needs visual.",
  footage_laptop: "Real footage or a screen recording playing on a laptop. Needs visual.",
  end_card: "Closing card with the brand, one line and a button.",
  // Lessons (written by the app from a recording's own log of actions, never chosen freely by a model)
  demo: "A stretch of a real screen recording with the camera on what matters: from/to seconds, focus, clicks, chip.",
  card: "One limit, one reason or one source, in words.",
  check: "A result checked line by line against what was expected.",
  lesson_end: "Closing card of a lesson: the next lesson and the brand.",
  // Technical scenes (Update 011): diagrams drawn by the engine from the data the storyboard gives; see technical.ts
  tech_card: "What a source says about one thing, set large.", tech_moe: "Dense model against a mixture of experts.", tech_network: "A signal crossing a small neural network.", tech_flow: "Boxes and the path between them: pipeline, hub or loop.",
  tech_memory: "A bar of memory filled part by part.", tech_bars: "Bars for figures that have a source.", tech_tokens: "Words in and out one piece at a time; a context window.", tech_lanes: "Two lanes side by side: local and cloud, CPU and GPU.",
  tech_timeline: "Dated points on a line.", tech_vectors: "Meanings as places: search by meaning.",
} as const;
export type BeatName = keyof typeof BEATS;
const names = Object.keys(BEATS) as [BeatName, ...BeatName[]];

/** Models sometimes decorate words with Markdown; it would be read aloud and shown, so it is removed. */
export const plain = (v: unknown) => (typeof v === "string" ? v.replace(/<\/?(?:b|i|u|em|strong|br)\s*\/?>/gi, "").replace(/\*\*|__|`/g, "").replace(/(^|\s)[*_](\S[^*_]*\S)[*_](?=\s|[.,;:!?]|$)/g, "$1$2") : v);
const s = (max: number, min = 0) => z.preprocess(plain, z.string().trim().min(min).max(max));
export const beatSchema = z.object({
  beat: z.enum(names),
  /** Narration, also shown as subtitles. */
  say: s(220, 1),
  /** How to speak it when that differs from the text (times, brand names). */
  spoken: s(260).optional(),
  labels: z.array(s(44)).max(4).optional(),
  chat: z.array(s(120)).max(6).optional(),
  emphasis: z.array(s(24)).max(2).optional(),
  /** Filmed beats: what must be seen, in plain English words, and optionally the library clip to use. */
  visual: s(160).optional(),
  clip: s(40).optional(),
  /** A faceless video fills the screen with every clip, a wide one cropped to the middle, instead of showing it in a window. */
  fill: z.boolean().optional(),
  line: s(70).optional(),
  button: s(34).optional(),
  // Lesson beats. The numbers come from the recording's log, in the recording's own seconds and pixels.
  from: z.number().min(0).max(36_000).optional(), to: z.number().min(0).max(36_000).nullable().optional(), size: z.tuple([z.number().int().min(64).max(8000), z.number().int().min(64).max(8000)]).optional(),
  focus: z.tuple([z.number(), z.number(), z.number(), z.number()]).nullable().optional(), box: z.boolean().optional(), steady: z.boolean().optional(), maxZoom: z.number().min(1).max(4).optional(), zoomOut: z.boolean().optional(), minSeconds: z.number().min(1).max(30).optional(),
  clicks: z.array(z.object({ at: z.number(), x: z.number(), y: z.number() })).max(12).optional(),
  /** Update 011: the area the recorder wrote down (camera, no outline), what the step does, and the exact words to set large under the recording. */
  view: z.tuple([z.number(), z.number(), z.number(), z.number()]).nullable().optional(), action: z.enum(["click", "type", "key", "scroll", "show", "check", "system"]).optional(),
  read: z.object({ label: s(40), text: s(160), code: z.boolean().optional() }).nullable().optional(),
  /** The data of a technical scene, checked against the scene's own shape in technical.ts. */
  data: z.record(z.string(), z.unknown()).optional(),
  chip: s(90).optional(), n: s(6).optional(), title: s(90).optional(), fastLabel: s(20).optional(), subtitles: z.boolean().optional(),
  kind: z.enum(["limit", "source", "why"]).optional(), kicker: s(40).optional(), heading: s(90).optional(), lines: z.array(s(160)).max(4).optional(), sub: s(120).optional(), url: s(120).optional(),
  source: z.object({ title: s(160), ref: s(120).optional(), url: s(300).optional(), date: s(80).optional() }).nullable().optional(),
  cols: z.array(s(40)).max(2).optional(), rows: z.array(z.object({ label: s(40), want: s(60), got: s(60), ok: z.boolean() })).max(8).optional(), foot: s(160).optional(),
});
export const LESSON_BEATS: ReadonlySet<string> = new Set(["demo", "card", "check", "lesson_end"]);
export const TECH_BEATS: ReadonlySet<string> = new Set(["tech_card", "tech_moe", "tech_network", "tech_flow", "tech_memory", "tech_bars", "tech_tokens", "tech_lanes", "tech_timeline", "tech_vectors"]);
/** A figure followed by what it promises: "in 24 ore", "+30%", "10 clienti", "da 99 euro". */
export const PROMISE = /\d+\s*(ore|ora|giorni|giorno|settimane|minuti|mesi|%|per cento|€|euro|clienti|contatti|vendite|hours?|days?|weeks?|customers|leads|percent)(?![\p{L}])/iu;
export const footagePlanSchema = z.object({
  title: s(140).default(""),
  voice: z.enum(["if_sara", "im_nicola", "af_heart", "am_michael"]).default("im_nicola"),
  speed: z.number().min(0.85).max(1.2).default(1.05),
  mood: z.enum(["uplift", "tension", "night"]).default("uplift"),
  bpm: z.number().int().min(70).max(140).default(100),
  keywords: z.array(s(30)).max(12).default([]),
  beats: z.array(beatSchema).min(3).max(18),
  /** A lesson is built by the app from a recording's log: its scenes are demo, card, check and lesson_end only. */
  lesson: z.boolean().optional(), /** A technical explanation: an opening line, diagrams from the catalogue, one limit, a closing card. */ technical: z.boolean().optional(), lang: z.enum(["en", "it"]).optional(), grade: z.enum(["film", "clean"]).optional(), thumbAt: z.number().min(0).max(600).optional(),
  subs: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional(), lexicon: z.record(z.string(), z.string()).optional(),
}).superRefine((p, ctx) => {
  if (p.technical) {
    p.beats.forEach((b, i) => { if (!TECH_BEATS.has(b.beat) && !["hook_kinetic", "card", "check", "lesson_end", "demo"].includes(b.beat)) ctx.addIssue({ code: "custom", path: ["beats", i], message: "A technical explanation uses its opening line, technical scenes, cards and its closing card only." }); if (TECH_BEATS.has(b.beat) && !b.data) ctx.addIssue({ code: "custom", path: ["beats", i], message: "A technical scene needs its data." }); });
    if (p.beats.filter((b) => TECH_BEATS.has(b.beat)).length < 2) ctx.addIssue({ code: "custom", message: "A technical explanation shows at least two technical scenes." });
    return;
  }
  if (p.lesson) {
    p.beats.forEach((b, i) => { if (!LESSON_BEATS.has(b.beat) && !TECH_BEATS.has(b.beat)) ctx.addIssue({ code: "custom", path: ["beats", i], message: "A lesson uses demo, card, check and lesson_end scenes only." }); if (b.beat === "demo" && (!b.clip || !b.size)) ctx.addIssue({ code: "custom", path: ["beats", i], message: "A demo scene names its recording and the recording's size." }); });
    if (p.beats.filter((b) => b.beat === "demo").length < 2) ctx.addIssue({ code: "custom", message: "A lesson shows its recording in at least two scenes." });
    if (p.beats[p.beats.length - 1]!.beat !== "lesson_end") ctx.addIssue({ code: "custom", message: "A lesson ends with lesson_end." });
    p.beats.forEach((b, i) => { if (/\[[^\]]{1,40}\]|\{[^}]{1,40}\}|<[^>]{1,40}>/.test(b.say)) ctx.addIssue({ code: "custom", path: ["beats", i, "say"], message: "A placeholder was left in the text. Write the real words." }); });
    return;
  }
  if (p.beats.length > 10) ctx.addIssue({ code: "custom", message: "At most 10 scenes." });
  p.beats.forEach((b, i) => { if (LESSON_BEATS.has(b.beat)) ctx.addIssue({ code: "custom", path: ["beats", i], message: "Lesson scenes belong to lessons." }); });
  if (!p.beats[0]!.beat.startsWith("hook_")) ctx.addIssue({ code: "custom", message: "The first beat must be an opening (hook_…)." });
  p.beats.forEach((b, i) => { if (isFilmed(b.beat) && !b.visual) ctx.addIssue({ code: "custom", path: ["beats", i, "visual"], message: "A filmed beat must say what is seen (visual)." }); });
  if (p.beats[p.beats.length - 1]!.beat !== "end_card") ctx.addIssue({ code: "custom", message: "The last beat must be end_card." });
  p.beats.forEach((b, i) => { if (PROMISE.test(b.say)) ctx.addIssue({ code: "custom", path: ["beats", i, "say"], message: "Do not promise a time, a price, a percentage or a number of customers." }); });
  p.beats.forEach((b, i) => { if (/\[[^\]]{1,40}\]|\{[^}]{1,40}\}|<[^>]{1,40}>/.test(b.say)) ctx.addIssue({ code: "custom", path: ["beats", i, "say"], message: "A placeholder was left in the text. Write the real words." }); });
  if (p.beats.slice(1).some((b) => b.beat.startsWith("hook_"))) ctx.addIssue({ code: "custom", message: "An opening beat can only come first." });
});
/** Beats whose picture is a real clip. */
export function isFilmed(b: string): boolean { return b === "hook_footage" || b === "footage" || b === "footage_phone" || b === "footage_laptop" || b === "demo"; }
export type FootagePlan = z.infer<typeof footagePlanSchema>;

/** Rules given to the AI for one footage plan. */
export function beatsPrompt(o: { hasWebsite: boolean; seconds: number; footage: boolean; clips: Array<{ id: string; shows: string; seconds: number | null; width?: number | null; height?: number | null }>; only?: boolean }): string {
  const words = Math.round(o.seconds * 2.1);
  return [
    "Each video is a list of beats. A beat is a moving scene. Use only these beats:",
    ...names.filter((n) => !LESSON_BEATS.has(n) && (o.hasWebsite || !n.startsWith("my_site")) && (o.footage || !isFilmed(n))).map((n) => `- ${n}: ${BEATS[n]}`),
    `Rules: 5 to 8 beats; the first is a hook_… beat and its "say" is the hook (max 11 words); the last is end_card (needs "line" and "button"). About ${words} spoken words in total for ${o.seconds} seconds. Write "say" the way a person talks. Labels: max 5 words. Demo sites belong to a fictional company; never present them as a real customer or a real result. Never promise a time, a price, a percentage or a number of customers.`,
    ...(o.footage ? [
      `Film first: open with hook_footage and make at least half of the beats filmed (hook_footage, footage, footage_phone, footage_laptop${o.hasWebsite ? ", my_site_tour, my_site_phone" : ""}). "visual" says in 4 to 9 plain English words what the camera sees, and it must show what "say" talks about at that moment: people, hands, places, objects, actions. No abstract ideas, no text, no brands. Do not repeat a visual.`,
      o.clips.length ? `Clips available now. When one shows what a beat needs, put its id in "clip" (and still write "visual"):\n<data>${JSON.stringify(o.clips.slice(0, 60).map((c) => ({ id: c.id, shows: c.shows, seconds: c.seconds && Math.round(c.seconds), shape: (c.width ?? 0) > (c.height ?? 0) ? "wide" : "tall" })))}</data>\nA wide screen recording goes in footage_laptop and a tall one in footage_phone. Use each clip once.${o.only ? " These are the only pictures there are: every filmed beat must name one of them in \"clip\", and what is said in that beat must be about what that clip shows. Clips of our own website or work are good examples: never place one under a sentence about a problem, a slow site or a competitor. When a sentence is about a problem and no clip shows that problem, use a demonstration beat for it." : ""}` : "",
    ].filter(Boolean) : []),
    'Beat shape: {"beat":"…","say":"…","spoken":"(only if a number or name must be read differently)","visual":"(filmed beats)","clip":"(optional)","labels":["…"],"chat":["…"],"emphasis":["one word of the hook"],"line":"…","button":"…"}',
  ].join("\n");
}
