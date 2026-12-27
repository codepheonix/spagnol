/**
 * Update 011 §3, §5, §7. A technical explanation made of scenes that draw a concept from data.
 *
 * The model chooses scenes from a fixed catalogue and fills in words and figures; the diagrams themselves are
 * drawn by the scene engine (packages/creative/scenes/tech.js) and cannot be changed by a model. Three ways of
 * knowing are kept apart and said on screen: what this installation measured, what someone else published, and
 * what the documentation and papers describe. A figure with no source is refused; a published figure is never
 * shown as our own; no piece names a universal winner.
 */
import { z } from "zod";

const t = (max: number, min = 1) => z.string().trim().min(min).max(max);
export const EVIDENCE_MODES = { measured: "Our own measured experiment", published: "Analysis of published benchmarks", architecture: "Architecture analysis from documentation and papers" } as const;
export type EvidenceMode = keyof typeof EVIDENCE_MODES;
const evidence = z.enum(["concept", "measured", "published", "documented", "registry"]);
const node = z.object({ label: t(34), sub: t(30, 0).optional() });

/** What each scene is for and what it must be given. The words are shown to the model; the shapes are enforced by rule. */
export const TECH_SCENES = {
  tech_card: { what: "What one source says about one thing (a model's page, a release note), set large.", fields: 'name, rows [{k,v}] (2–5), source (where it was read, with the date)', data: z.object({ title: t(60), name: t(60), rows: z.array(z.object({ k: t(24), v: t(60) })).min(2).max(5), source: t(90), evidence: z.enum(["registry", "documented"]).default("registry") }) },
  tech_moe: { what: "A dense model against a mixture of experts: every part works on every token, or a router wakes a few.", fields: "experts (4–16), active (1–4); stored and used ONLY when a source gives the counts, then source too", data: z.object({ title: t(60), experts: z.number().int().min(4).max(16).default(8), active: z.number().int().min(1).max(4).default(2), mode: z.enum(["dense", "moe", "both"]).default("both"), stored: t(24, 0).optional(), used: t(24, 0).optional(), source: t(90, 0).optional() }) },
  tech_network: { what: "A signal crossing the layers of a small neural network.", fields: "labels [input, middle, output], note (one sentence)", data: z.object({ title: t(60), labels: z.array(t(24)).max(3).default([]), note: t(90, 0).optional() }) },
  tech_flow: { what: "Boxes and the path between them: a pipeline (RAG, document processing, model loading), a hub (one host and its MCP servers), or a loop (an agent thinking, calling a tool, reading the result).", fields: 'layout "pipeline" | "hub" | "loop", nodes [{label, sub}] (2–6; hub: the first is the centre; loop with exit: the last is where the loop ends), exit true or false (loop only), packet (one word that travels)', data: z.object({ title: t(60), layout: z.enum(["pipeline", "hub", "loop"]), nodes: z.array(node).min(2).max(6), exit: z.boolean().optional(), packet: t(16, 0).optional() }) },
  tech_memory: { what: "One bar of memory filled part by part (weights, cache, the rest), with what is left free or what does not fit.", fields: "total, unit, parts [{label, value}] (1–5), source, evidence", data: z.object({ title: t(60), total: z.number().positive(), unit: t(6), parts: z.array(z.object({ label: t(40), value: z.number().min(0) })).min(1).max(5), source: t(90), evidence: z.enum(["measured", "published", "documented"]) }) },
  tech_bars: { what: "Bars for figures that have a source: speeds, scores, sizes, costs.", fields: "unit, rows [{label, value, note}] (2–5), lower (true when lower is better), source, evidence", data: z.object({ title: t(60), unit: t(14), rows: z.array(z.object({ label: t(40), value: z.number(), note: t(40, 0).optional() })).min(2).max(5), lower: z.boolean().optional(), source: t(90), evidence: z.enum(["measured", "published", "documented"]) }) },
  tech_tokens: { what: "Words going in and coming out one piece at a time; with window, the oldest pieces fall out of a fixed-size context window.", fields: "prompt, answer, window (a number of pieces, only to show a context window); speed ONLY when measured, then source and evidence", data: z.object({ title: t(60), prompt: t(90), answer: t(140), window: z.number().int().min(4).max(30).optional(), speed: z.number().positive().optional(), source: t(90, 0).optional(), evidence: z.enum(["concept", "measured"]).default("concept") }) },
  tech_lanes: { what: "Two lanes side by side: local against cloud (where the text travels), or CPU against GPU.", fields: 'mode "local_cloud" | "cpu_gpu" | "custom", left {title, steps[]}, right {title, steps[]}, border (one sentence, local_cloud)', data: z.object({ title: t(60), mode: z.enum(["local_cloud", "cpu_gpu", "custom"]), left: z.object({ title: t(26), steps: z.array(t(40)).max(4).default([]) }), right: z.object({ title: t(26), steps: z.array(t(40)).max(4).default([]) }), border: t(80, 0).optional() }) },
  tech_timeline: { what: "Dated points on a line: releases, versions, what changed when.", fields: "points [{date, label}] (2–5), source", data: z.object({ title: t(60), points: z.array(z.object({ date: t(20), label: t(48) })).min(2).max(5), source: t(90), evidence: z.enum(["registry", "documented", "published"]).default("registry") }) },
  tech_vectors: { what: "Meanings as places: a question lands near what means the same (vector search).", fields: "query, near [2–4 short phrases], far [2–4 short phrases]", data: z.object({ title: t(60), query: t(44), near: z.array(t(28)).min(2).max(4), far: z.array(t(28)).max(4).default([]) }) },
} as const;
export type TechBeat = keyof typeof TECH_SCENES;
export const TECH_BEAT_NAMES = Object.keys(TECH_SCENES) as [TechBeat, ...TechBeat[]];

const scene = z.object({ beat: z.enum(TECH_BEAT_NAMES), say: t(220, 12), data: z.record(z.string(), z.unknown()) });
export const technicalContent = z.object({
  title: t(80, 6), mode: z.enum(Object.keys(EVIDENCE_MODES) as [EvidenceMode, ...EvidenceMode[]]),
  hook: z.object({ say: t(160, 12) }),
  scenes: z.array(scene).min(3).max(6),
  /** What it means in practice, and one thing it costs or cannot do. A technical piece with no limit named is refused. */
  close: z.object({ say: t(220, 12), limit: t(160, 8), heading: t(60, 4) }),
  /** The last sentence: what the viewer can now explain to someone else. */
  outro: t(140, 8),
  next: t(60, 0).default(""), caption: t(600, 20), hashtags: z.array(z.string().trim().regex(/^#[\p{L}\p{N}_]{2,40}$/u)).min(1).max(8),
}).superRefine((v, ctx) => {
  v.scenes.forEach((s, i) => { const r = TECH_SCENES[s.beat].data.safeParse(s.data); if (!r.success) ctx.addIssue({ code: "custom", path: ["scenes", i, "data"], message: `${s.beat}: ${r.error.issues.slice(0, 3).map((x) => `${x.path.join(".")} ${x.message}`).join("; ")}` }); });
  if (new Set(v.scenes.map((s) => s.beat)).size < Math.min(3, v.scenes.length)) ctx.addIssue({ code: "custom", path: ["scenes"], message: "Use at least three different kinds of scene: the same diagram three times teaches nothing new." });
});
export type Technical = z.infer<typeof technicalContent>;

/** Everything the piece says and shows, as text, for the checks that read words and figures. */
export function technicalText(x: Technical): { text: string; opening: string; scenes: string[] } {
  const flat = (v: unknown): string => (v === null || v === undefined ? "" : typeof v === "object" ? Object.values(v as object).map(flat).join(" ") : String(v));
  const scenes = x.scenes.map((s) => `${s.say} ${flat(s.data)}`);
  return { text: [x.title, x.hook.say, ...scenes, x.close.say, x.close.limit, x.outro, x.caption].join("\n"), opening: x.hook.say, scenes };
}

const WINNER = /\b(the best (model|one|choice)|best model|clear winner|the winner|beats (every|all)|outperforms (every|all)|is better than (every|all)|unbeatable|il migliore in assoluto|il modello migliore|il vincitore|batte tutti|imbattibile)\b/i;
const OURS = /\b(we|i) (measured|tested|ran|benchmarked)|our (own )?(test|tests|measurement|measurements|benchmark|run|runs|experiment)|abbiamo (misurato|testato|provato)|nostr[oaie] (test|misur\w+|prov[ae]|esperiment\w+)\b/i;
export interface TechCheck { name: string; ok: boolean; note: string }
/**
 * The rules of Update 011 §7 on one technical piece. `measured` is the text of this installation's own
 * measurements (the facts marked "our own test"); `sources` are the titles and links the brief stands on.
 */
export function technicalChecks(x: Technical, o: { measured: string; sources: Array<{ title: string; url: string; /** Figures the app itself found on that page. */ found?: string[] }> }): TechCheck[] {
  const out: TechCheck[] = [], all = technicalText(x), nums = (s: string) => [...s.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => m[0].replace(",", "."));
  const data = x.scenes.map((s) => ({ beat: s.beat, d: s.data as Record<string, unknown> }));
  // 1. The mode on the label is the mode of the evidence.
  const has = (e: string) => data.some((s) => s.d.evidence === e);
  const modeOk = x.mode === "measured" ? has("measured") : x.mode === "published" ? has("published") && !has("measured") : !has("measured") && !has("published");
  out.push({ name: "Evidence mode", ok: modeOk, note: modeOk ? `Labelled as: ${EVIDENCE_MODES[x.mode]}.` : x.mode === "measured" ? "It says it rests on our own measurements, and no scene shows one." : x.mode === "published" ? "It says it analyses published figures: it must show them with their source, and must not show a figure as measured by us." : "An architecture analysis shows no benchmark figures: only what the documentation and the papers describe." });
  // 2. Nothing is called our own measurement unless the figure is on file as one.
  const mine = data.filter((s) => s.d.evidence === "measured").flatMap((s) => { const rows = (s.d.rows as Array<{ value: number }> | undefined)?.map((r) => String(r.value)) ?? [], parts = (s.d.parts as Array<{ value: number }> | undefined)?.map((r) => String(r.value)) ?? [], sp = s.d.speed != null ? [String(s.d.speed)] : []; return [...rows, ...parts, ...sp]; });
  const known = new Set(nums(o.measured)), strangers = mine.filter((n) => !known.has(n) && !known.has(String(Number(n))));
  out.push({ name: "Our own measurements", ok: strangers.length === 0, note: strangers.length ? `Shown as measured by us, and not among the measurements on file: ${[...new Set(strangers)].slice(0, 5).join(", ")}.` : mine.length ? "Every figure shown as ours is on file as our own measurement." : "No figure is shown as ours." });
  const claims = !has("measured") && OURS.test(all.text);
  out.push({ name: "Published is not ours", ok: !claims, note: claims ? "The words speak of our own test or measurement, and the piece shows none: published figures are never told as our experiment." : "The words do not claim an experiment the piece does not show." });
  // 3. A published or documented figure names a source the brief stands on.
  const outside = data.filter((s) => ["published", "documented", "registry"].includes(String(s.d.evidence)) && typeof s.d.source === "string").filter((s) => { const src = String(s.d.source).toLowerCase(); return !o.sources.some((k) => { const host = (() => { try { return new URL(k.url).hostname.replace(/^www\./, "").split(".").slice(-2, -1)[0] ?? ""; } catch { return ""; } })(); return (host.length > 2 && src.includes(host)) || k.title.toLowerCase().split(/\W+/).filter((w) => w.length > 4).some((w) => src.includes(w)); }); });
  out.push({ name: "Sources named on screen", ok: outside.length === 0, note: outside.length ? `A scene names a source that is not among the brief's sources: "${String(outside[0]!.d.source).slice(0, 80)}".` : "Every source named on screen is one the brief stands on." });
  // Update 017: when the sources were handed in by an assistant, the app read them. Every published figure must be on one of those pages.
  const readBy = o.sources.filter((k) => k.found);
  if (readBy.length) { const on = new Set(readBy.flatMap((k) => k.found!)), drawn = data.filter((s) => ["published", "documented", "registry"].includes(String(s.d.evidence))).flatMap((s) => [...((s.d.rows as Array<{ value?: unknown }>) ?? []), ...((s.d.parts as Array<{ value?: unknown }>) ?? [])]).map((r) => r.value).filter((v): v is number => typeof v === "number").map(String), lost = [...new Set(drawn.filter((v) => !on.has(v)))];
    out.push({ name: "Figures found at the source", ok: !lost.length, note: lost.length ? `Not found on the pages named as sources: ${lost.slice(0, 5).join(", ")}.` : "Every published figure was found on a page named as its source, opened by the app." }); }
  // 4. No universal winner, and one limit said plainly.
  const win = WINNER.exec(all.text);
  out.push({ name: "No universal winner", ok: !win, note: win ? `"${win[0]}" names a winner. Say which model suits which task, and why.` : "No model is called the best in general." });
  return out;
}

/** The request for one technical piece: the catalogue, what is on file, and the three ways of knowing. */
const KEEP = new Set(["type", "properties", "required", "items", "enum", "minItems", "maxItems", "maxLength", "minLength", "anyOf", "additionalProperties"]);
/** A whole number with a small range is written as the list of allowed numbers, because the model server's grammar ignores minimum and maximum (seen in the Update 011 run: "experts" of 32 where the scene draws at most 16). */
const range = (x: Record<string, unknown>): unknown[] | null => x.type === "integer" && typeof x.minimum === "number" && typeof x.maximum === "number" && x.maximum - x.minimum <= 64 ? Array.from({ length: x.maximum - x.minimum + 1 }, (_, i) => (x.minimum as number) + i) : null;
const prune = (x: unknown, inProps = false): unknown => !inProps && x && typeof x === "object" && !Array.isArray(x) && range(x as Record<string, unknown>) ? { enum: range(x as Record<string, unknown>) } : Array.isArray(x) ? x.map((v) => prune(v)) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x as Record<string, unknown>).filter(([k]) => inProps || KEEP.has(k)).map(([k, v]) => [k, k === "properties" ? prune(v, true) : k === "maxLength" && typeof v === "number" && v > 240 ? undefined : prune(v)]).filter(([, v]) => v !== undefined)) : x;
/** A scene's data rules as a JSON Schema a local model server can build a grammar from: lengths and counts are kept, number ranges and defaults are left to the check that reads the answer. */
export function dataShape(beat: TechBeat): unknown { return prune(z.toJSONSchema(TECH_SCENES[beat].data, { io: "input" })); }

export function technicalShape(o: { measured: string[]; registry: string[]; sources: Array<{ title: string; url: string }>; durationSec?: number }) {
  // A local model server turns maxLength into a grammar nested one level per character and refuses past 256 levels (seen in the Update 011 run: it crashed on a 500-character caption).
  // Longer limits are left out of the shape; the text is still checked against them when the answer is read.
  const cap = (n: number) => (n <= 240 ? { type: "string", maxLength: n } : { type: "string" });
  // Each scene's own data rules go into the shape, so that a model held to the shape cannot write a label longer than the scene can draw.
  // (Seen in the Update 011 run: with "data" left open, both editions of a technical piece were lost to a label a few characters too long.)
  const sceneSchema = { anyOf: TECH_BEAT_NAMES.map((b) => ({ type: "object", additionalProperties: false, required: ["beat", "say", "data"], properties: { beat: { type: "string", enum: [b] }, say: cap(210), data: dataShape(b) } })) };
  const schema = { type: "object", additionalProperties: false, required: ["title", "mode", "hook", "scenes", "close", "outro", "next", "caption", "hashtags"], properties: { title: cap(80), mode: { type: "string", enum: Object.keys(EVIDENCE_MODES) }, hook: { type: "object", additionalProperties: false, required: ["say"], properties: { say: cap(150) } }, scenes: { type: "array", minItems: 3, maxItems: 5, items: sceneSchema }, close: { type: "object", additionalProperties: false, required: ["say", "limit", "heading"], properties: { say: cap(210), limit: cap(150), heading: cap(56) } }, outro: cap(130), next: cap(56), caption: cap(500), hashtags: { type: "array", minItems: 3, maxItems: 6, items: cap(40) } } };
  const shape = [
    'One JSON object: {"title":"","mode":"measured | published | architecture","hook":{"say":"the technical question, in one sentence"},"scenes":[{"beat":"a scene from the catalogue","say":"what the narrator says while it is on screen, one or two sentences","data":{…the fields of that scene…}}],"close":{"heading":"3 to 6 words","say":"what this means in practice","limit":"one thing it costs or cannot do"},"outro":"one sentence: what the viewer can now explain to someone else","next":"the subject of the next piece, or empty","caption":"","hashtags":["#…"]}',
    "Scenes you may use (3 to 5 of them, at least three different kinds). Every scene has a title of at most 8 words:",
    ...TECH_BEAT_NAMES.map((b) => `- ${b}: ${TECH_SCENES[b].what} data: { title, ${TECH_SCENES[b].fields} }`),
    `mode says how this piece knows what it says: "measured" = it shows figures from OUR measurements listed below, and only those; "published" = it shows figures someone else published, each with its source, and never calls them ours; "architecture" = it explains how the thing is built from the documentation and papers, with no benchmark figures.`,
    "A diagram shows only what a source states. Do not add a number, a layer, a part or a step to make it more impressive. Do not name a winner: say which suits which task, and why.",
    o.measured.length ? `Our own measurements on file (the only figures that may be labelled "measured"):\n${o.measured.map((m) => `- ${m}`).join("\n")}` : 'No measurement of ours is on file: the mode cannot be "measured".',
    o.registry.length ? `Read from the registry and release pages (may be shown with evidence "registry", source as written):\n${o.registry.map((m) => `- ${m}`).join("\n")}` : "",
    o.sources.length ? `The sources this piece stands on (name them in "source" when a scene shows what they say):\n${o.sources.map((s) => `- ${s.title} (${s.url})`).join("\n")}` : "",
  ].filter(Boolean).join("\n");
  return { schema, shape, maxTokens: 1500 };
}

const WORDS = { en: { know: "What it costs", next: "Next" }, it: { know: "Cosa costa", next: "Prossimo" } } as const;
/** The storyboard: the question, the scenes in order, one card with the limit, the closing card. */
export function technicalBoard(x: Technical, o: { language: "en" | "it"; series?: string | null; brandUrl?: string | null; angle?: string; keywords?: string[] }) {
  const W = WORDS[o.language];
  const beats = [
    { beat: "hook_kinetic", say: x.hook.say },
    ...x.scenes.map((s) => ({ beat: s.beat, say: s.say, data: TECH_SCENES[s.beat].data.parse(s.data) })),
    { beat: "card", say: x.close.say, kind: "limit", kicker: W.know, heading: x.close.heading, lines: [x.close.limit] },
    { beat: "lesson_end", say: x.outro, line: x.next || x.title, sub: `${W.next}${o.series ? ` · ${o.series}` : ""}`.slice(0, 120), url: (o.brandUrl ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "").slice(0, 120) },
  ];
  return { variants: [{ angle: (o.angle ?? x.title).slice(0, 190), title: x.title, voice: o.language === "en" ? "am_michael" : "im_nicola", mood: "night", speed: 1.0, keywords: (o.keywords ?? []).slice(0, 6), technical: true, lang: o.language, grade: "clean", thumbAt: 4.5,
    subs: { subBottom: 1540, size: 96, maxChars: 18 }, beats, captionInstagram: x.caption, captionTiktok: x.caption, hashtags: x.hashtags }] };
}
