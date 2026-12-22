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
  my_site_tour: "Real recording of the workspace's own website on a laptop, scrolling. Only if the workspace has a website.",
  my_site_phone: "Real recording of the workspace's own website on a phone, scrolling. Only if the workspace has a website.",
  night_enquiry: "23:47, a phone lights up with a new enquiry. chat[0] is the message.",
  chat: "An automatic assistant answers in a chat and offers two times. Uses chat (4 to 6 short messages, customer first, alternating).",
  calendar: "The appointment flies into the week calendar.",
  dashboard: "A dashboard counts enquiries and appointments (labelled as demonstration data).",
  morning: "Morning: the laptop opens on an overnight summary; labels are its lines (up to 3).",
  end_card: "Closing card with the brand, one line and a button.",
} as const;
export type BeatName = keyof typeof BEATS;
const names = Object.keys(BEATS) as [BeatName, ...BeatName[]];

const s = (max: number) => z.string().trim().max(max);
export const beatSchema = z.object({
  beat: z.enum(names),
  /** Narration, also shown as subtitles. */
  say: s(220).min(1),
  /** How to speak it when that differs from the text (times, brand names). */
  spoken: s(260).optional(),
  labels: z.array(s(44)).max(3).optional(),
  chat: z.array(s(120)).max(6).optional(),
  emphasis: z.array(s(24)).max(2).optional(),
  line: s(70).optional(),
  button: s(34).optional(),
});
export const footagePlanSchema = z.object({
  title: s(140).default(""),
  voice: z.enum(["if_sara", "im_nicola"]).default("im_nicola"),
  speed: z.number().min(0.85).max(1.2).default(1.05),
  mood: z.enum(["uplift", "tension", "night"]).default("uplift"),
  bpm: z.number().int().min(70).max(140).default(100),
  keywords: z.array(s(30)).max(12).default([]),
  beats: z.array(beatSchema).min(3).max(10),
}).superRefine((p, ctx) => {
  if (!p.beats[0]!.beat.startsWith("hook_")) ctx.addIssue({ code: "custom", message: "The first beat must be an opening (hook_…)." });
  if (p.beats[p.beats.length - 1]!.beat !== "end_card") ctx.addIssue({ code: "custom", message: "The last beat must be end_card." });
  if (p.beats.slice(1).some((b) => b.beat.startsWith("hook_"))) ctx.addIssue({ code: "custom", message: "An opening beat can only come first." });
});
export type FootagePlan = z.infer<typeof footagePlanSchema>;

/** Rules given to the AI for one footage plan. */
export function beatsPrompt(o: { hasWebsite: boolean; seconds: number }): string {
  const words = Math.round(o.seconds * 2.1);
  return [
    "Each video is a list of beats. A beat is a moving scene. Use only these beats:",
    ...names.filter((n) => o.hasWebsite || !n.startsWith("my_site")).map((n) => `- ${n}: ${BEATS[n]}`),
    `Rules: 5 to 8 beats; the first is a hook_… beat and its "say" is the hook (max 11 words); the last is end_card (needs "line" and "button"). About ${words} spoken words in total for ${o.seconds} seconds. Write "say" the way a person talks. Labels: max 5 words. Demo sites belong to a fictional company; never present them as a real customer or a real result.`,
    'Beat shape: {"beat":"…","say":"…","spoken":"(only if a number or name must be read differently)","labels":["…"],"chat":["…"],"emphasis":["one word of the hook"],"line":"…","button":"…"}',
  ].join("\n");
}
