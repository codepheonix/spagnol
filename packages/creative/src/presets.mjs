// Beat name -> scene. The three demonstration storyboards are the single source of the scenes:
// a preset is one of their scenes with the words replaced by the plan's.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../storyboards");
const load = (f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")).scenes;
const v1 = load("demo-1-trasformazione.json"), v2 = load("demo-2-clienti-persi.json"), v3 = load("demo-3-mentre-dormi.json");

const site = (kind) => ({ type: "clip", dur: 4.6, transition: "zoom", camera: kind === "desktop" ? [[0, [1.0, 540, 930]], [4.6, [1.07, 540, 930]]] : [[0, [1.08, 540, 800]], [4.6, [1.14, 540, 800]]], params: { frame: kind === "desktop" ? "laptop" : "phone", site: kind } });
const clip = (frame, dur = 3.2) => ({ type: "clip", dur, transition: frame === "full" ? "cut" : "zoom", camera: frame === "full" ? [[0, [1.0, 540, 960]], [dur, [1.06, 540, 960]]] : [[0, [1.04, 540, 860]], [dur, [1.1, 540, 860]]], params: { frame } });
const kin = (dur) => ({ type: "kinetic", dur, transition: "cut", camera: [[0, [1.0, 540, 900]], [dur, [1.05, 540, 900]]], params: { lines: [] } });
export const PRESETS = {
  hook_old_site: v1[0], old_site_tour: v1[1], old_site_phone: v1[2], transform_laptop: v1[3], new_site_tour: v1[4], phone_booking: v1[5], end_card: v1[6],
  hook_search: v2[0], search: v2[1], slow_site: v2[2], competitor: v2[3], transform_phone: v2[4],
  hook_night: v3[0], night_enquiry: v3[1], chat: v3[2], calendar: v3[3], dashboard: v3[4], morning: v3[5],
  my_site_tour: site("desktop"),
  my_site_phone: site("mobile"),
  hook_kinetic: { ...kin(3.2), overlay: { text: "", start: 0.1, gap: 0.09 }, subtitles: false },
  kinetic: kin(3.4),
  // lessons: a real recording, a card with one limit or one source, a checked result, a closing card
  demo: { type: "demo", dur: 3.2, transition: "cut", params: {} },
  card: { type: "card", dur: 3.6, transition: "fade", params: {} },
  check: { type: "check", dur: 4.6, transition: "fade", params: {} },
  lesson_end: { type: "end", dur: 3.4, transition: "fade", params: { look: "terminal" } },
  // technical scenes (Update 011): diagrams drawn from data; see scenes/tech.js
  ...Object.fromEntries(["tech_network", "tech_moe", "tech_flow", "tech_memory", "tech_bars", "tech_tokens", "tech_lanes", "tech_timeline", "tech_vectors", "tech_card"].map((t) => [t, { type: t, dur: 5, transition: "cut", params: {} }])),
  diagram: { type: "diagram", dur: 4.2, transition: "zoom", camera: [[0, [1.0, 540, 900]], [4.2, [1.04, 540, 900]]], params: { nodes: [] } },
  hook_footage: { ...clip("full", 3.4), overlay: { text: "", start: 0.1, gap: 0.09 }, subtitles: false },
  footage: clip("full"),
  footage_phone: clip("phone"),
  footage_laptop: clip("laptop"),
};
// These pairs are one continuous picture: the cut between them must not re-enter the device.
const MATCH = new Set(["hook_old_site>old_site_tour", "hook_search>search", "search>slow_site", "slow_site>competitor", "hook_night>night_enquiry", "transform_laptop>new_site_tour", "transform_phone>phone_booking"]);

const clean = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export const TECH_BEATS = ["tech_network", "tech_moe", "tech_flow", "tech_memory", "tech_bars", "tech_tokens", "tech_lanes", "tech_timeline", "tech_vectors", "tech_card"];
/** What each technical scene must be given. A figure without its source is refused here, before anything is drawn. */
export function checkTech(beat, d = {}) {
  const num = (v) => typeof v === "number" && isFinite(v), need = (ok, what) => { if (!ok) throw new Error(`The scene "${beat}" needs ${what}.`); };
  if (beat === "tech_flow") need(Array.isArray(d.nodes) && d.nodes.length >= 2 && d.nodes.every((n) => n && n.label), "2 to 7 boxes, each with its words");
  if (beat === "tech_memory") { need(Array.isArray(d.parts) && d.parts.length >= 1 && d.parts.every((x) => x.label && num(x.value)), "its parts, each with a number"); need(d.source && d.evidence && d.evidence !== "concept", "the source of its figures and how they were obtained"); }
  if (beat === "tech_bars") { need(Array.isArray(d.rows) && d.rows.length >= 2 && d.rows.every((x) => x.label && num(x.value)), "at least two rows, each with a number"); need(d.source && ["measured", "published", "documented"].includes(d.evidence), "the source of its figures and how they were obtained (measured, published or documented)"); }
  if (beat === "tech_tokens") { need(d.prompt && d.answer, "the words that go in and the words that come out"); if (d.speed != null) need(num(d.speed) && d.source && d.evidence === "measured", "a measured speed with its source, or no speed at all"); }
  if (beat === "tech_lanes") need(d.left?.title && d.right?.title, "a title for each side");
  if (beat === "tech_timeline") need(Array.isArray(d.points) && d.points.length >= 2 && d.points.every((x) => x.date && x.label) && d.source, "two to six dated points and their source");
  if (beat === "tech_vectors") need(d.query && Array.isArray(d.near) && d.near.length >= 2, "a question and at least two near meanings");
  if (beat === "tech_card") need(d.name && Array.isArray(d.rows) && d.rows.length >= 2 && d.source, "a name, at least two rows and the source they were read from");
  if (beat === "tech_moe" && (d.stored || d.used)) need(d.source, "the source of the parameter counts it shows");
  return d;
}
/** One true example of each scene, for previews and tests. The figures are this installation's own measurements and registry readings of December 2026. */
export const TECH_SAMPLE = {
  tech_card: { title: "What the model's page says", name: "Qwen/Qwen4-35B-A3B", rows: [{ k: "Published", v: "3 December 2026" }, { k: "Licence", v: "Apache 2.0" }, { k: "Access", v: "open download" }], source: "Hugging Face, read 23 Dec 2026", evidence: "registry" },
  tech_moe: { title: "Dense or a mixture of experts", experts: 8, active: 2, mode: "both" },
  tech_network: { title: "A signal crosses the layers", labels: ["input", "hidden layers", "output"] },
  tech_flow: { title: "How an answer with sources is built", layout: "pipeline", nodes: [{ label: "Question" }, { label: "Turn it into numbers", sub: "embedding" }, { label: "Search the vector store" }, { label: "Passages found" }, { label: "Model writes the answer" }] },
  tech_memory: { title: "Does the model fit in memory?", total: 8.4, unit: "GB", parts: [{ label: "Model file loaded", value: 4.7 }, { label: "Rest of the process at its peak", value: 0.6 }], source: "our run of 22 Dec 2026, 2 CPU cores", evidence: "measured" },
  tech_bars: { title: "Words per second on two CPU cores", unit: "tokens/s", rows: [{ label: "Qwen2.5 0.5B (Q4_K_M)", value: 28.9 }, { label: "Qwen2.5 1.5B (Q4_K_M)", value: 13 }, { label: "Ministral 3 8B (IQ4_XS)", value: 2.65 }], source: "our runs of 22 Dec 2026, median of 2", evidence: "measured" },
  tech_tokens: { title: "A model writes one piece at a time", prompt: "Explain what a local model is", answer: "A local model runs on your own computer" },
  tech_lanes: { title: "Where your words travel", mode: "local_cloud", left: { title: "On your computer", steps: ["You type", "The model runs here"] }, right: { title: "In the cloud", steps: ["You type", "Sent over the internet", "Runs on the provider's servers"] }, border: "On the right your text leaves your machine" },
  tech_timeline: { title: "Releases read from the registry", points: [{ date: "3 Dec 2026", label: "Qwen4-35B-A3B on Hugging Face" }, { date: "19 Dec 2026", label: "Ollama v0.40.25" }], source: "Hugging Face and GitHub, read 23 Dec 2026", evidence: "registry" },
  tech_vectors: { title: "Search by meaning", query: "How do I get paid faster?", near: ["late invoices", "payment reminders"], far: ["office plants", "team lunch"] },
};
const REAL = new Set([...TECH_BEATS, "demo", "card", "check", "lesson_end", "hook_kinetic", "kinetic", "diagram", "hook_footage", "footage", "footage_phone", "footage_laptop", "my_site_tour", "my_site_phone", "end_card"]);
/** What the small label in the corner must say: which pictures are staged, and which were made by AI. */
export const labelFor = (plan, footage = {}) => [plan.beats.some((b) => !REAL.has(b.beat)) && "Scene dimostrative", Object.values(footage).some((f) => f.generated) && "Immagini generate con AI"].filter(Boolean).join(" · ");

const LESSON = new Set(["demo", "card", "check", "lesson_end"]);
/** A technical explanation opens with one spoken line over its title, not with a staged scene. */
export function compileBoard(plan, { id, label, footage = {}, websiteUrl = null, brandName = "" } = {}) {
  label ??= labelFor(plan, footage);
  const scenes = plan.beats.map((b, i) => {
    const base = PRESETS[b.beat];
    if (!base) throw new Error(`Unknown beat "${b.beat}"`);
    if (TECH_BEATS.includes(b.beat)) {
      // The diagram's data comes from the storyboard as it is; the scene draws only what it is given.
      const s = structuredClone(base); s.vo = b.say; if (b.spoken) s.say = b.spoken; if (!b.say) delete s.vo;
      s.params = { ...checkTech(b.beat, b.data || {}), lang: plan.lang === "it" ? "it" : "en" };
      return s;
    }
    if (LESSON.has(b.beat)) {
      const s = structuredClone(base); s.vo = b.say; if (b.spoken) s.say = b.spoken; if (!b.say) delete s.vo;
      if (b.beat === "demo") {
        if (!footage[i]?.file) throw new Error(`Beat ${i + 1} shows a recording, and none was given.`);
        if (!Array.isArray(b.size)) throw new Error(`Beat ${i + 1} needs the size of its recording.`);
        s.params = { file: footage[i].file, from: b.from ?? 0, to: b.to ?? null, size: b.size, focus: b.focus || null, box: b.box, clicks: b.clicks || [], chip: b.chip || "", n: b.n || "", title: b.title || "", steady: Boolean(b.steady), maxZoom: b.maxZoom, zoomOut: b.zoomOut, fastLabel: b.fastLabel, view: b.view || null, action: b.action || null, read: b.read || null };
        if (b.minSeconds) s.dur = b.minSeconds;
      } else if (b.beat === "card") s.params = { kind: b.kind || "limit", kicker: b.kicker || "", heading: b.heading || "", lines: b.lines || [], source: b.source || null };
      else if (b.beat === "check") s.params = { kicker: b.kicker || "", heading: b.heading || "", cols: b.cols || [], rows: b.rows || [], foot: b.foot || "" };
      else s.params = { look: "terminal", line: b.line || b.say, sub: b.sub || "", brand: String(brandName).slice(0, 22), url: b.url || "" };
      if (b.subtitles === false) s.subtitles = false;
      return s;
    }
    const s = structuredClone(base), prev = plan.beats[i - 1]?.beat, next = plan.beats[i + 1]?.beat;
    s.vo = b.say; if (b.spoken) s.say = b.spoken; else delete s.say;
    const joined = prev && MATCH.has(`${prev}>${b.beat}`);
    s.params.enter = joined ? false : i > 0;
    if (base.type === "clip" && base.params.frame === "full" && i > 0) s.camera = i % 2 ? base.camera : [[0, [1.06, 540, 960]], [base.dur, [1.0, 540, 960]]]; // push in, then pull out
    s.transition = next && MATCH.has(`${b.beat}>${next}`) ? "cut" : base.type === "clip" && base.params.frame === "full" ? "cut" : base.transition === "cut" ? "zoom" : base.transition;
    if (b.beat.startsWith("hook_")) {
      const words = b.say.split(/\s+/).map(clean), em = (b.emphasis || []).map(clean).filter((w) => words.includes(w));
      s.overlay = { ...s.overlay, text: b.say, emphasis: em.length ? em : [words[words.length - 1]] };
      s.subtitles = false;
      if (b.beat === "hook_night") s.params.clockAt = 99;
    }
    const L = b.labels || [];
    if (s.params.marks) s.params.marks = L.length ? s.params.marks.slice(0, L.length).map((m, k) => ({ ...m, label: L[k] })) : [];
    if (s.params.caption) { if (L[0]) s.params.caption.text = L[0]; else delete s.params.caption; }
    if (b.beat === "morning" && L.length) { s.params.items = L; s.params.itemsAt = s.params.itemsAt.slice(0, L.length); }
    if (b.beat === "calendar" && L[0]) s.params.newEv.label = L[0];
    if (b.beat === "night_enquiry" && b.chat?.[0]) s.params.notif.text = b.chat[0];
    if (b.beat === "chat" && b.chat?.length >= 3) {
      const said = s.params.script.filter((m) => m.kind === "me" || m.kind === "bot");
      b.chat.slice(0, said.length).forEach((t, k) => { said[k].text = t; });
      if (b.chat.length < said.length) { const drop = new Set(said.slice(b.chat.length)); s.params.script = s.params.script.filter((m) => !drop.has(m)); }
    }
    if (b.beat === "kinetic") s.params.lines = L.length ? L.slice(0, 3) : b.say.replace(/[.!?]+$/, "").split(/,\s*|\s+(?=(?:ma|e|che|perché|but|and|so)\s)/i).slice(0, 3);
    if (b.beat === "diagram") { if (L.length < 2) throw new Error(`Beat ${i + 1} is a diagram and needs 2 to 4 labels.`); s.params.nodes = L.slice(0, 4); }
    if (b.beat === "end_card") Object.assign(s.params, { line: b.line || b.say, button: b.button || "Scrivici", word: String(brandName).slice(0, 22) });
    if (b.beat.startsWith("my_site")) {
      if (!websiteUrl) throw new Error("This beat films the workspace's website, but no website is saved in the workspace.");
      s.params.url = websiteUrl; s.params.labels = L.slice(0, 2);
    }
    if (["hook_footage", "footage", "footage_phone", "footage_laptop"].includes(b.beat)) {
      if (!footage[i]?.file) throw new Error(`Beat ${i + 1} has no clip.`);
      // A screen recording keeps its shape: wide ones play on the laptop, tall ones on the phone.
      if (b.beat === "footage_phone" && footage[i].wide) Object.assign(s, structuredClone(PRESETS.footage_laptop));
      else if (b.beat === "footage_laptop" && footage[i].wide === false) Object.assign(s, structuredClone(PRESETS.footage_phone));
      // A wide recording shown "full screen" would lose its sides: it plays in a wide window instead.
      if (footage[i].wide && !b.fill && (b.beat === "footage" || b.beat === "hook_footage")) Object.assign(s.params, { frame: "window", ...(b.beat === "hook_footage" ? { top: 900 } : {}) });
      Object.assign(s.params, { file: footage[i].file, start: footage[i].start ?? 0, labels: b.beat === "hook_footage" ? [] : L.slice(0, 2) });
    }
    delete s.stills;
    return s;
  });
  return { id, title: plan.title, label, reference: null, voice: plan.voice, speed: plan.speed, music: { bpm: plan.bpm, mood: plan.mood, seed: [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) }, keywords: plan.keywords, scenes, ...(plan.lang ? { lang: plan.lang } : {}), ...(plan.grade ? { grade: plan.grade } : {}), ...(plan.thumbAt != null ? { thumbAt: plan.thumbAt } : {}), ...(plan.subs ? { subs: plan.subs } : {}), ...(plan.lexicon ? { lexicon: plan.lexicon } : {}) };
}
