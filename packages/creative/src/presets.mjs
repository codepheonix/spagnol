// Beat name -> scene. The three demonstration storyboards are the single source of the scenes:
// a preset is one of their scenes with the words replaced by the plan's.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../storyboards");
const load = (f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")).scenes;
const v1 = load("demo-1-trasformazione.json"), v2 = load("demo-2-clienti-persi.json"), v3 = load("demo-3-mentre-dormi.json");

const site = (device, top, camera) => ({ type: "site", dur: 4.6, transition: "zoom", camera, params: { device, site: "shot", top, scroll: [[0, 0], [0.9, 0], [4.2, 900]], ...(device === "laptop" ? { cursor: [[0, 600, 420], [1.2, 520, 300], [4.4, 560, 340]] } : { touch: [[0.8, 250, 700], [2.4, 250, 320]], touchShow: [[0.7, 2.5]] }) } });
export const PRESETS = {
  hook_old_site: v1[0], old_site_tour: v1[1], old_site_phone: v1[2], transform_laptop: v1[3], new_site_tour: v1[4], phone_booking: v1[5], end_card: v1[6],
  hook_search: v2[0], search: v2[1], slow_site: v2[2], competitor: v2[3], transform_phone: v2[4],
  hook_night: v3[0], night_enquiry: v3[1], chat: v3[2], calendar: v3[3], dashboard: v3[4], morning: v3[5],
  my_site_tour: site("laptop", 620, [[0, [1.0, 540, 930]], [4.6, [1.07, 540, 930]]]),
  my_site_phone: site("phone", 330, [[0, [1.08, 540, 800]], [4.6, [1.14, 540, 800]]]),
};
// These pairs are one continuous picture: the cut between them must not re-enter the device.
const MATCH = new Set(["hook_old_site>old_site_tour", "hook_search>search", "search>slow_site", "slow_site>competitor", "hook_night>night_enquiry", "transform_laptop>new_site_tour", "transform_phone>phone_booking"]);

const clean = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function compileBoard(plan, { id, label = "Concetto originale dimostrativo", shots = {} } = {}) {
  const scenes = plan.beats.map((b, i) => {
    const base = PRESETS[b.beat];
    if (!base) throw new Error(`Unknown beat "${b.beat}"`);
    const s = structuredClone(base), prev = plan.beats[i - 1]?.beat, next = plan.beats[i + 1]?.beat;
    s.vo = b.say; if (b.spoken) s.say = b.spoken; else delete s.say;
    const joined = prev && MATCH.has(`${prev}>${b.beat}`);
    s.params.enter = joined ? false : i > 0;
    s.transition = next && MATCH.has(`${b.beat}>${next}`) ? "cut" : base.transition === "cut" ? "zoom" : base.transition;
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
    if (b.beat === "end_card") Object.assign(s.params, { line: b.line || b.say, button: b.button || "Scrivici" });
    if (b.beat.startsWith("my_site")) {
      const k = b.beat === "my_site_tour" ? "desktop" : "mobile";
      if (!shots[k]) throw new Error("This beat needs a recording of the workspace's website, and none could be made.");
      s.params.shot = shots[k];
    }
    delete s.stills;
    return s;
  });
  return { id, title: plan.title, label, reference: null, voice: plan.voice, speed: plan.speed, music: { bpm: plan.bpm, mood: plan.mood, seed: [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) }, keywords: plan.keywords, scenes };
}
