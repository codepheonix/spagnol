/**
 * Template video engine (Mode A): real MP4s made only with FFmpeg — no paid API.
 *
 * Layers: an animated brand gradient (FFmpeg `gradients`), light film grain and a vignette, then an
 * ASS script rendered by libass with the Poppins fonts shipped in assets/fonts: brand mark, progress
 * bar, hook with a pop-in, numbered scene titles that slide in, word-by-word highlighted subtitles,
 * soft moving shapes, and a call-to-action end card. A generated ambient tone gives the file an audio
 * track (no voice yet). Text stays inside platform safe margins.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import type * as FsP from "node:fs/promises";
import type * as Fs from "node:fs";
import { loadFfmpeg, run } from "./video-join";

export type VideoFormat = "9:16" | "16:9" | "1:1" | "4:5";
export const FORMAT_SIZE: Record<VideoFormat, { w: number; h: number }> = {
  "9:16": { w: 1080, h: 1920 },
  "16:9": { w: 1920, h: 1080 },
  "1:1": { w: 1080, h: 1080 },
  "4:5": { w: 1080, h: 1350 },
};

export interface TemplateScene { title: string; subtitles: string[]; seconds?: number }
export interface TemplateSpec {
  format: VideoFormat;
  durationSec: number;
  brandName: string;
  website?: string | null;
  hook: string;
  scenes: TemplateScene[];
  cta: string;
  ctaSub?: string | null;
  /** 0, 1 or 2 — picks the colour theme, so variants look different. */
  theme: number;
}

interface Theme { name: string; c0: string; c1: string; c2: string; accent: string; soft: string }
export const THEMES: Theme[] = [
  { name: "ultraviolet", c0: "0x07061a", c1: "0x231255", c2: "0x4a22b8", accent: "8B5CF6", soft: "C4B5FD" },
  { name: "deep-teal", c0: "0x031214", c1: "0x0a3a3f", c2: "0x0f766e", accent: "14B8A6", soft: "99F6E4" },
  { name: "ember", c0: "0x120a03", c1: "0x3a2206", c2: "0x9a4d08", accent: "F59E0B", soft: "FDE68A" },
];

const fsp = () => process.getBuiltinModule("node:fs/promises") as typeof FsP;
const fs = () => process.getBuiltinModule("node:fs") as typeof Fs;

/** The folder with the Poppins TTFs (OFL), found from this file or from the working folder. */
export function fontsDir(): string {
  const candidates = [
    process.env.IGERALD_FONTS_DIR,
    (() => { try { return path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets", "fonts"); } catch { return undefined; } })(),
    path.join(process.cwd(), "packages", "core", "assets", "fonts"),
    path.join(process.cwd(), "..", "..", "packages", "core", "assets", "fonts"),
  ].filter((x): x is string => Boolean(x));
  for (const c of candidates) if (fs().existsSync(path.join(c, "Poppins-ExtraBold.ttf"))) return c;
  throw new Error("The video fonts were not found on this server.");
}

// ---------------------------------------------------------------------------------------------
// ASS script
// ---------------------------------------------------------------------------------------------

/** ASS colour (&HAABBGGRR) from RRGGBB and an alpha 0 (opaque) … 255 (clear). */
const col = (rgb: string, alpha = 0) => `&H${alpha.toString(16).padStart(2, "0").toUpperCase()}${rgb.slice(4, 6)}${rgb.slice(2, 4)}${rgb.slice(0, 2)}`.toUpperCase();
const ts = (sec: number) => {
  const cs = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
};
/** Plain text for ASS: no override blocks, no escapes, one line. */
export function assText(t: string): string {
  return String(t ?? "").replace(/[\r\n]+/g, " ").replace(/\\/g, "∖").replace(/[{}]/g, (c) => (c === "{" ? "(" : ")")).replace(/\s+/g, " ").trim();
}
/** Breaks text into lines of about `max` characters (whole words). */
export function wrap(text: string, max: number): string {
  const words = assText(text).split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines.join("\\N");
}
/** Subtitle chunks of a few words, so each fits on screen. */
export function chunk(text: string, words = 5): string[] {
  const w = assText(text).split(" ").filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < w.length; i += words) out.push(w.slice(i, i + words).join(" "));
  return out;
}
const circle = (r: number) => `m ${r} 0 b ${r * 1.55} 0 ${r * 2} ${r * 0.45} ${r * 2} ${r} b ${r * 2} ${r * 1.55} ${r * 1.55} ${r * 2} ${r} ${r * 2} b ${r * 0.45} ${r * 2} 0 ${r * 1.55} 0 ${r} b 0 ${r * 0.45} ${r * 0.45} 0 ${r} 0`;
const rect = (w: number, h: number) => `m 0 0 l ${w} 0 l ${w} ${h} l 0 ${h}`;
const pill = (w: number, h: number) => {
  const r = h / 2;
  return `m ${r} 0 l ${w - r} 0 b ${w - r * 0.45} 0 ${w} ${r * 0.45} ${w} ${r} b ${w} ${r * 1.55} ${w - r * 0.45} ${h} ${w - r} ${h} l ${r} ${h} b ${r * 0.45} ${h} 0 ${r * 1.55} 0 ${r} b 0 ${r * 0.45} ${r * 0.45} 0 ${r} 0`;
};

export interface Timeline { hook: [number, number]; scenes: Array<[number, number]>; cta: [number, number] }

/** Hook first, call to action last, scenes share the middle in proportion to their asked length. */
export function timeline(spec: TemplateSpec): Timeline {
  const D = spec.durationSec;
  const hook = Math.min(3.2, Math.max(2, D * 0.11));
  const cta = Math.min(5, Math.max(2.5, D * 0.14));
  const middle = Math.max(1, D - hook - cta);
  const weights = spec.scenes.map((s) => Math.max(1, Number(s.seconds) || 1));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let t = hook;
  const scenes = weights.map((w) => {
    const start = t;
    t += (middle * w) / total;
    return [start, t] as [number, number];
  });
  return { hook: [0, hook], scenes, cta: [D - cta, D] };
}

export function buildAss(spec: TemplateSpec): string {
  const { w: W, h: H } = FORMAT_SIZE[spec.format];
  const th = THEMES[spec.theme % THEMES.length]!;
  const u = Math.min(W, H) / 1080; // scale unit
  const tall = H / W > 1.3;
  const safeTop = Math.round(tall ? H * 0.11 : H * 0.07);
  const safeBottom = Math.round(tall ? H * 0.2 : H * 0.12);
  const side = Math.round(W * 0.08);
  const tl = timeline(spec);
  const D = spec.durationSec;

  const styles = [
    `Style: Brand,Poppins SemiBold,${Math.round(40 * u)},${col("FFFFFF")},${col("FFFFFF")},${col("000000")},${col("000000", 255)},0,0,0,0,100,100,1,0,1,0,0,7,${side},${side},${safeTop},1`,
    `Style: Hook,Poppins ExtraBold,${Math.round((tall ? 112 : 84) * u)},${col("FFFFFF")},${col("FFFFFF")},${col("000000", 160)},${col("000000", 140)},0,0,0,0,100,100,-1,0,1,0,6,5,${side},${side},0,1`,
    `Style: Title,Poppins ExtraBold,${Math.round((tall ? 100 : 72) * u)},${col("FFFFFF")},${col("FFFFFF")},${col("000000", 160)},${col("000000", 150)},0,0,0,0,100,100,-1,0,1,0,5,5,${side},${side},0,1`,
    `Style: Badge,Poppins ExtraBold,${Math.round(40 * u)},${col("FFFFFF")},${col("FFFFFF")},${col("000000")},${col("000000", 255)},0,0,0,0,100,100,1,0,1,0,0,5,0,0,0,1`,
    `Style: Sub,Poppins SemiBold,${Math.round((tall ? 64 : 50) * u)},${col("FFFFFF")},${col("FFFFFF", 110)},${col("000000", 40)},${col("000000", 90)},0,0,0,0,100,100,0,0,3,${Math.round(16 * u)},0,2,${side},${side},${Math.round(tall ? H * 0.3 : safeBottom)},1`,
    `Style: Cta,Poppins ExtraBold,${Math.round((tall ? 84 : 70) * u)},${col("FFFFFF")},${col("FFFFFF")},${col("000000", 160)},${col("000000", 140)},0,0,0,0,100,100,-1,0,1,0,6,5,${side},${side},0,1`,
    `Style: CtaSub,Poppins SemiBold,${Math.round(44 * u)},${col(th.soft)},${col(th.soft)},${col("000000")},${col("000000", 255)},0,0,0,0,100,100,0,0,1,0,0,5,${side},${side},0,1`,
    `Style: Ghost,Poppins ExtraBold,${Math.round((tall ? 520 : 360) * u)},${col("FFFFFF", 236)},${col("FFFFFF", 236)},${col("000000")},${col("000000", 255)},0,0,0,0,100,100,-8,0,1,0,0,5,0,0,0,1`,
    `Style: Shape,Poppins Regular,20,${col("FFFFFF")},${col("FFFFFF")},${col("000000")},${col("000000", 255)},0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1`,
  ];
  const ev: string[] = [];
  const add = (layer: number, a: number, b: number, style: string, text: string) => ev.push(`Dialogue: ${layer},${ts(a)},${ts(b)},${style},,0,0,0,,${text}`);

  // Soft shapes drifting across the whole video.
  const r1 = Math.round(W * 0.42);
  const r2 = Math.round(W * 0.3);
  add(0, 0, D, "Shape", `{\\an7\\move(${-r1 * 0.6},${H * 0.05},${W * 0.15},${H * 0.12})\\bord0\\shad0\\blur${Math.round(60 * u)}\\1c${col(th.accent)}\\1a&HC8&\\p1}${circle(r1)}`);
  add(0, 0, D, "Shape", `{\\an7\\move(${W * 0.55},${H * 0.62},${W * 0.4},${H * 0.5})\\bord0\\shad0\\blur${Math.round(50 * u)}\\1c${col(th.soft)}\\1a&HD8&\\p1}${circle(r2)}`);

  // Brand mark and progress bar.
  add(5, 0, D, "Brand", `{\\fad(400,300)}${assText(spec.brandName)}`);
  const barY = safeTop - Math.round(26 * u);
  const barW = W - side * 2;
  const barH = Math.max(4, Math.round(6 * u));
  add(4, 0, D, "Shape", `{\\an7\\pos(${side},${barY})\\bord0\\shad0\\1c&HFFFFFF&\\1a&HC0&\\p1}${rect(barW, barH)}`);
  add(5, 0, D, "Shape", `{\\an7\\pos(${side},${barY})\\bord0\\shad0\\1c${col(th.accent)}\\clip(${side},0,${side},${H})\\t(0,${Math.round(D * 1000)},\\clip(${side},0,${side + barW},${H}))\\p1}${rect(barW, barH)}`);

  // Hook.
  const [h0, h1] = tl.hook;
  const hookText = wrap(spec.hook, tall ? 15 : 28);
  const hookY = H * (tall ? 0.43 : 0.45);
  const hookLines = hookText.split("\\N").length;
  add(6, h0, h1, "Hook", `{\\an5\\pos(${W / 2},${hookY})\\fad(120,220)\\fscx72\\fscy72\\t(0,380,\\fscx100\\fscy100)}${hookText}`);
  add(5, h0, h1, "Shape", `{\\an5\\pos(${W / 2},${Math.round(hookY + (hookLines * (tall ? 112 : 84) * 1.22 * u) / 2 + 48 * u)})\\bord0\\shad0\\1c${col(th.accent)}\\fad(200,200)\\fscx0\\t(150,700,\\fscx100)\\p1}${rect(Math.round(220 * u), Math.round(10 * u))}`);

  // Scenes: number badge (a real sequence), title sliding up, word-highlighted subtitles.
  const n = spec.scenes.length;
  spec.scenes.forEach((sc, i) => {
    const [a, b] = tl.scenes[i]!;
    const titleY = H * (tall ? 0.42 : 0.38);
    const badgeY = titleY - Math.round((tall ? 250 : 170) * u);
    if (n > 1) add(1, a, b, "Ghost", `{\\an5\\move(${W / 2},${titleY + 30 * u},${W / 2},${titleY - 30 * u})\\fad(300,300)}${String(i + 1).padStart(2, "0")}`);
    const br = Math.round(58 * u);
    if (n > 1) {
      add(5, a, b, "Shape", `{\\an5\\pos(${W / 2},${badgeY})\\bord0\\shad0\\1c${col(th.accent)}\\fad(150,150)\\fscx40\\fscy40\\t(0,300,\\fscx100\\fscy100)\\p1}${circle(br)}`);
      add(6, a, b, "Badge", `{\\an5\\pos(${W / 2},${badgeY})\\fad(150,150)}${i + 1}/${n}`);
    }
    add(6, a, b, "Title", `{\\an5\\move(${W / 2},${titleY + 70 * u},${W / 2},${titleY},0,320)\\fad(160,200)}${wrap(sc.title, tall ? 16 : 30)}`);
    const parts = sc.subtitles.flatMap((s) => chunk(s, tall ? 4 : 7));
    if (!parts.length) return;
    const lead = 0.35;
    const span = Math.max(0.5, b - a - lead - 0.15);
    const each = span / parts.length;
    parts.forEach((p, j) => {
      const s0 = a + lead + j * each;
      const words = p.split(" ");
      const per = Math.max(8, Math.floor((each * 100 * 0.85) / words.length));
      const karaoke = words.map((wd) => `{\\kf${per}}${wd}`).join(" ");
      add(7, s0, s0 + each - 0.04, "Sub", `{\\fad(80,60)}${karaoke}`);
    });
  });

  // Call to action.
  const [c0, c1] = tl.cta;
  add(6, c0, c1, "Cta", `{\\an5\\pos(${W / 2},${H * 0.4})\\fad(200,300)\\fscx80\\fscy80\\t(0,350,\\fscx100\\fscy100)}${wrap(spec.cta, tall ? 18 : 30)}`);
  if (spec.ctaSub) add(6, c0 + 0.25, c1, "CtaSub", `{\\an5\\pos(${W / 2},${H * 0.4 + Math.round((tall ? 200 : 150) * u)})\\fad(250,300)}${wrap(spec.ctaSub, 34)}`);
  if (spec.website) {
    const pw = Math.round(Math.min(W - side * 2, (assText(spec.website).length * 30 + 140) * u));
    const ph = Math.round(110 * u);
    const py = H * (tall ? 0.6 : 0.66);
    add(5, c0 + 0.4, c1, "Shape", `{\\an5\\pos(${W / 2},${py})\\bord0\\shad0\\1c${col(th.accent)}\\fad(200,300)\\t(0,600,\\fscx104\\fscy104)\\t(600,1200,\\fscx100\\fscy100)\\p1}${pill(pw, ph)}`);
    add(6, c0 + 0.4, c1, "Badge", `{\\an5\\pos(${W / 2},${py})\\fad(200,300)\\fs${Math.round(46 * u)}}${assText(spec.website)}`);
  }

  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${W}`,
    `PlayResY: ${H}`,
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    "YCbCr Matrix: TV.709",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    ...styles,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...ev,
    "",
  ].join("\n");
}

// ---------------------------------------------------------------------------------------------
// Render, thumbnail, checks
// ---------------------------------------------------------------------------------------------

export interface RenderResult { video: Buffer; thumbnail: Buffer; width: number; height: number; durationSec: number; ms: number }

export async function renderTemplateVideo(spec: TemplateSpec, opts: { timeoutMs?: number } = {}): Promise<RenderResult> {
  await loadFfmpeg();
  const { mkdtemp, readFile, rm, writeFile } = fsp();
  const { tmpdir } = process.getBuiltinModule("node:os") as typeof import("node:os");
  const dir = await mkdtemp(path.join(tmpdir(), "igerald-tpl-"));
  const started = Date.now();
  try {
    const { w: W, h: H } = FORMAT_SIZE[spec.format];
    const th = THEMES[spec.theme % THEMES.length]!;
    const D = Math.max(5, Math.min(120, spec.durationSec));
    await writeFile(path.join(dir, "plan.ass"), buildAss({ ...spec, durationSec: D }), "utf8");
    const fonts = fontsDir();
    const out = path.join(dir, "out.mp4");
    // A soft chord with a slow swell: an honest "ambient tone", not music or a voice.
    const pad = "0.05*sin(2*PI*110*t)*(0.65+0.35*sin(2*PI*0.2*t))+0.035*sin(2*PI*164.81*t)*(0.6+0.4*sin(2*PI*0.13*t+1))+0.03*sin(2*PI*220*t)+0.015*sin(2*PI*329.63*t)*(0.5+0.5*sin(2*PI*0.31*t))";
    await run([
      "-hide_banner", "-loglevel", "error", "-y",
      "-f", "lavfi", "-i", `gradients=s=${W}x${H}:c0=${th.c0}:c1=${th.c1}:c2=${th.c2}:nb_colors=3:x0=0:y0=0:x1=${W}:y1=${H}:speed=0.012:d=${D}:r=30:type=linear`,
      "-f", "lavfi", "-i", `aevalsrc='${pad}':s=44100:c=stereo:d=${D}`,
      "-filter_complex", `[0:v]noise=alls=5:allf=t,vignette=PI/4.5,subtitles=filename=plan.ass:fontsdir='${fonts}',format=yuv420p[v];[1:a]lowpass=f=1800,afade=t=in:d=1.2,afade=t=out:st=${Math.max(0, D - 1.8)}:d=1.8,volume=0.9[a]`,
      "-map", "[v]", "-map", "[a]",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-profile:v", "high", "-r", "30",
      "-c:a", "aac", "-b:a", "128k", "-t", String(D), "-movflags", "+faststart", out,
    ], opts.timeoutMs ?? 240_000, dir);
    const thumb = path.join(dir, "thumb.jpg");
    const at = Math.min(D - 0.5, Math.max(0.6, timeline({ ...spec, durationSec: D }).hook[1] * 0.55));
    await run(["-hide_banner", "-loglevel", "error", "-y", "-ss", String(at), "-i", out, "-frames:v", "1", "-vf", "scale=720:-2", "-q:v", "3", thumb], 60_000);
    return { video: await readFile(out), thumbnail: await readFile(thumb), width: W, height: H, durationSec: D, ms: Date.now() - started };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export interface ProbeResult { ok: boolean; width: number | null; height: number | null; durationSec: number | null; video: boolean; audio: boolean; errors: string[] }

/** What FFmpeg reads from the file (streams, size, length), plus a full decode to catch damage. */
export async function probeVideo(bytes: Buffer): Promise<ProbeResult> {
  await loadFfmpeg();
  const { mkdtemp, rm, writeFile } = fsp();
  const { tmpdir } = process.getBuiltinModule("node:os") as typeof import("node:os");
  const dir = await mkdtemp(path.join(tmpdir(), "igerald-probe-"));
  try {
    const f = path.join(dir, "v.mp4");
    await writeFile(f, bytes);
    const info = await run(["-hide_banner", "-i", f, "-f", "null", "-t", "0.01", "-"], 60_000).then((r) => r.stderr).catch((e: Error) => e.message);
    const dur = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(info);
    const vid = /Stream #\d+:\d+[^\n]*Video:[^\n]*?, (\d{2,5})x(\d{2,5})/.exec(info);
    const decode = await run(["-v", "error", "-i", f, "-f", "null", "-"], 180_000).then((r) => r.stderr.trim()).catch((e: Error) => e.message);
    const errors = decode ? [decode.slice(0, 300)] : [];
    return {
      ok: !errors.length && Boolean(vid),
      width: vid ? Number(vid[1]) : null,
      height: vid ? Number(vid[2]) : null,
      durationSec: dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : null,
      video: Boolean(vid),
      audio: /Stream #\d+:\d+[^\n]*Audio:/.test(info),
      errors,
    };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
