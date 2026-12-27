// Storyboard -> finished MP4. Order: narration first (its length sets each scene's length),
// scene lengths snapped to the music's half-beat grid, scenes filmed, music and effects synthesised
// from the scenes' own cues, then one FFmpeg pass edits, grades, subtitles and mixes.
import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile, rename } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { openStage, filmScene, ffmpegPath, SCENES_DIR } from "./capture.mjs";
import { clipFrames, demoFrames, siteFrames } from "./frames.mjs";
import { buildAss } from "./subtitles.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const PY = path.resolve(here, "../python");
const FONTS = path.resolve(here, "../../core/assets/fonts");
const XFADE = { fade: "fade", fadeblack: "fadeblack", slideleft: "smoothleft", slideup: "smoothup", circle: "circleopen", zoom: "zoomin", wipe: "wipeleft" };

function run(cmd, args, { input, cwd, env } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
    p.on("close", (c) => (c === 0 ? resolve({ out, err }) : reject(new Error(`${path.basename(cmd)} exited ${c}: ${err.slice(-1500)}`))));
    if (input) p.stdin.end(input); else p.stdin.end();
  });
}
const clicks0 = (p) => (p.clicks || [])[0] || null;
/** Asks demo/focus.py where to look in one stretch. A machine without OpenCV answers null and the scene uses the recorder's own area. */
async function lookAt(file, job) {
  const r = await run(process.env.CREATIVE_PYTHON || "python3", [path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "demo", "focus.py"), file], { input: JSON.stringify([job]) });
  const o = JSON.parse(r.out); if (o.error) throw new Error(o.error);
  return { changed: o.scenes[0]?.changed ?? null, control: o.scenes[0]?.control ?? null, wordPx: o.wordPx ?? null };
}
const py = (script, job) => run(process.env.CREATIVE_PYTHON || "python3", [path.join(PY, script)], { input: JSON.stringify(job), env: { FFMPEG_PATH: ffmpegPath() } }).then((r) => JSON.parse(r.out));

const sha = (x) => createHash("sha256").update(x).digest("hex");
/** Runs make() unless a result for exactly the same input is already on disk. */
async function cached(file, key, needs, make) {
  try { const c = JSON.parse(await readFile(file, "utf8")); if (c.key === key && needs(c.value).every(existsSync)) return { value: c.value, hit: true }; } catch { /* no cache */ }
  const value = await make();
  await writeFile(file, JSON.stringify({ key, value }));
  return { value, hit: false };
}

export async function probe(file) {
  const ff = ffmpegPath();
  const { err } = await run(ff, ["-hide_banner", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const v = err.match(/Video: (\w+)[^\n]*?, (\d{3,4})x(\d{3,4})[^\n]*?([\d.]+) fps/);
  const a = err.match(/Audio: (\w+)[^\n]*?(\d+) Hz, (\w+)/);
  const d = err.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const I = [...err.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  const tp = [...err.matchAll(/Peak:\s+(-?[\d.]+) dBFS/g)].pop();
  return {
    video: v ? { codec: v[1], width: +v[2], height: +v[3], fps: +v[4] } : null,
    audio: a ? { codec: a[1], rate: +a[2], layout: a[3] } : null,
    duration: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : null,
    loudnessLufs: I ? +I[1] : null, truePeakDbfs: tp ? +tp[1] : null,
  };
}

/** The finish of the picture. "film" suits the dark device stage; "clean" leaves a product, a terminal or a whiteboard as filmed. */
const GRADES = { film: "eq=contrast=1.05:saturation=1.07:gamma=0.98,vignette=angle=PI/11,noise=alls=2:allf=t,", clean: "" };

export async function render(board, { outDir, modelDir, fps = 30, log = () => {} }) {
  await mkdir(outDir, { recursive: true });
  // how long each stage really took (a cached stage is quick: that is the saving, and it shows)
  const t0 = Date.now(), marks = [];
  const step = async (m) => { marks.push([m.startsWith("scene ") ? "filming" : m, Date.now()]); await log(m); };
  const bpm = board.music?.bpm ?? 100, half = 30 / bpm;
  const lead = 0.22, tail = 0.4;

  // 1. narration
  await step("narration");
  const lines = board.scenes.map((s, i) => s.vo ? { id: `vo${i + 1}`, show: s.vo, say: s.say, voice: s.voice, speed: s.speed } : null).filter(Boolean);
  // The language follows the voice when the storyboard names none: a… and b… voices are English, i… Italian.
  const lang = board.lang === "en" || (!board.lang && /^[ab][fm]_/.test(board.voice || "")) ? "en" : "it";
  const narJob = { lang, voice: board.voice || (lang === "en" ? "af_heart" : "if_sara"), speed: board.speed || 1.0, model_dir: modelDir, out_dir: path.join(outDir, "vo"), lexicon: board.lexicon || (lang === "en" ? { iGerald: "eye Gerald" } : { iGerald: "ai Gerald" }), lines };
  const narKey = sha(JSON.stringify(narJob) + (await readFile(path.join(PY, "narrate.py"), "utf8")));
  const { value: nar } = await cached(path.join(outDir, "narration.json"), narKey, (v) => v.lines.map((l) => l.wav), () => py("narrate.py", narJob));
  const byId = Object.fromEntries(nar.lines.map((l) => [l.id, l]));

  // 2. timeline: scene length = max(planned, narration + margins), snapped up to the half-beat grid
  const tl = [];
  let acc = 0;
  board.scenes.forEach((s, i) => {
    const vo = byId[`vo${i + 1}`];
    const need = vo ? lead + vo.dur + tail : 0;
    const dur = Math.ceil(Math.max(s.dur, need) / half - 1e-6) * half;
    const prev = tl[i - 1];
    const td = prev && prev.transition !== "cut" ? half : 0;
    const start = i === 0 ? 0 : acc - td;
    acc = start + dur;
    tl.push({ i, s, vo, dur: +dur.toFixed(4), start: +start.toFixed(4), td, transition: s.transition || (i === board.scenes.length - 1 ? "cut" : "fade") });
  });
  const total = +acc.toFixed(3);

  // 3. film the scenes
  let stage = null;
  const cues = [];
  const code = sha((await Promise.all(["stage.js", "stage.css", "sites.js", "lab.js", "learn.js"].map((f) => readFile(path.join(SCENES_DIR, f), "utf8")))).join(""));
  try {
    for (const x of tl) {
      await step(`scene ${x.i + 1}/${tl.length} ${x.s.type} ${x.dur.toFixed(2)}s`);
      const overlay = x.s.overlay ? { end: x.dur, ...x.s.overlay } : undefined;
      x.clip = path.join(outDir, `clip${x.i + 1}.mp4`);
      let params = x.s.params;
      if (x.s.type === "clip") {
        const dir = `frames${x.i + 1}`, key = params.file ? sha(JSON.stringify([sha(await readFile(params.file)), params.start, params.frame, x.dur])) : sha(JSON.stringify([params.url, params.site, x.dur]));
        const { value: count } = await cached(path.join(outDir, `${dir}.json`), key, (n) => [path.join(outDir, dir, `${String(n).padStart(4, "0")}.jpg`)], () => params.file ? clipFrames(params.file, path.join(outDir, dir), { start: params.start, dur: x.dur, frame: params.frame, fps }) : siteFrames(params.url, path.join(outDir, dir), { kind: params.site, dur: x.dur, fps }));
        params = { frame: params.frame, labels: params.labels, cls: params.cls, top: params.top, enter: params.enter, hideStatus: Boolean(params.file) && params.frame === "phone", dir, count, source: key };
      }
      if (x.s.type === "demo") {
        // clicks are given in the recording's own seconds; the scene needs them on its own clock
        const dir = `frames${x.i + 1}`, still = params.to == null || params.to <= params.from, key = sha(JSON.stringify([sha(await readFile(params.file)), params.from, params.to, x.dur, "demo"]));
        const { value: got } = await cached(path.join(outDir, `${dir}.json`), key, (v) => [path.join(outDir, dir, `${String(v.count).padStart(4, "0")}.jpg`)], () => demoFrames(params.file, path.join(outDir, dir), { from: params.from, to: params.to, dur: x.dur, fps, still }));
        // Where to look: found in the recording itself (what changed, the outline of what was pressed, how tall its words are).
        const c0 = clicks0(params), auto = await cached(path.join(outDir, `${dir}.focus.json`), sha(JSON.stringify([key, "focus2"])), () => [], () => lookAt(params.file, { i: 0, from: params.from, to: params.to ?? params.from + 0.2, ...(c0 ? { at: c0.at, x: c0.x, y: c0.y } : {}) })).then((r) => r.value).catch(() => null);
        const { file: _f, from: _a, to: _b, clicks = [], ...rest } = params; if (auto) rest.auto = auto;
        params = { ...rest, dir, count: got.count, speed: got.speed, clicks: clicks.map((c) => ({ x: c.x, y: c.y, t: (c.at - 0.25 - params.from) / got.speed })).filter((c) => c.t >= 0 && c.t < x.dur - 0.2), source: key };
      }
      const spec = { type: x.s.type, dur: x.dur, params, overlay, camera: x.s.camera, t0: x.start, bg: x.s.bg };
      const { value: r } = await cached(`${x.clip}.json`, sha(JSON.stringify([spec, fps, code])), () => [x.clip], async () => {
        stage ??= await openStage(outDir);
        return filmScene(stage, spec, x.clip, { fps });
      });
      r.cues.forEach((c) => cues.push({ ...c, t: x.start + c.t }));
      if (x.td) cues.push({ t: x.start, kind: "whoosh" });
    }
  } finally { await stage?.close(); }

  // 4. music and effects
  await step("music and effects");
  const aud = await py("audio.py", { dur: total, bpm, mood: board.music?.mood || "uplift", seed: board.music?.seed || 1, cues, music: path.join(outDir, "music.wav"), sfx: path.join(outDir, "sfx.wav") });

  // 5. subtitles from the measured word timings
  const subLines = tl.filter((x) => x.vo && x.s.subtitles !== false).map((x) => ({ words: x.vo.words.map((w) => ({ w: w.w, s: x.start + lead + w.s, e: x.start + lead + w.e })) }));
  const assFile = path.join(outDir, "subs.ass");
  await writeFile(assFile, buildAss({ lines: subLines, keywords: board.keywords, label: board.label, duration: total, ...(board.subs || {}) }));

  // 6. one FFmpeg pass
  await step("edit and mix");
  const args = ["-y", "-hide_banner", "-v", "error"];
  tl.forEach((x) => args.push("-i", x.clip));
  const voTl = tl.filter((x) => x.vo);
  voTl.forEach((x) => args.push("-i", x.vo.wav));
  args.push("-i", aud.music, "-i", aud.sfx);
  const nV = tl.length, nA = voTl.length, iMusic = nV + nA, iSfx = iMusic + 1;
  const f = [];
  tl.forEach((x) => f.push(`[${x.i}:v]fps=${fps},format=yuv420p,settb=1/${fps}[v${x.i}]`));
  let cur = "v0", len = tl[0].dur;
  for (let i = 1; i < nV; i++) {
    const tr = tl[i - 1].transition, out = `x${i}`;
    if (tr === "cut") { f.push(`[${cur}][v${i}]concat=n=2:v=1:a=0,settb=1/${fps}[${out}]`); len += tl[i].dur; }
    else { f.push(`[${cur}][v${i}]xfade=transition=${XFADE[tr] || "fade"}:duration=${half.toFixed(4)}:offset=${(len - half).toFixed(4)}[${out}]`); len += tl[i].dur - half; }
    cur = out;
  }
  const assEsc = assFile.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
  f.push(`[${cur}]${GRADES[board.grade] || GRADES.film}subtitles=filename='${assEsc}':fontsdir='${FONTS}',format=yuv420p[vout]`);
  voTl.forEach((x, k) => { const ms = Math.round((x.start + lead) * 1000); f.push(`[${nV + k}:a]aresample=48000,pan=stereo|c0=c0|c1=c0,adelay=${ms}|${ms},apad=whole_dur=${total}[a${k}]`); });
  f.push(`${voTl.map((_, k) => `[a${k}]`).join("")}amix=inputs=${nA}:normalize=0,asplit=2[vo][vokey]`);
  f.push(`[${iMusic}:a]volume=${board.music?.gain ?? 0.42}[mus]`);
  f.push(`[mus][vokey]sidechaincompress=threshold=0.02:ratio=9:attack=15:release=350:makeup=1[duck]`);
  f.push(`[${iSfx}:a]volume=${board.sfxGain ?? 0.7}[fx]`);
  f.push(`[vo][duck][fx]amix=inputs=3:normalize=0:duration=first,loudnorm=I=-14:TP=-2:LRA=11,aresample=48000,aformat=channel_layouts=stereo[aout]`);
  const out = path.join(outDir, `${board.id}.mp4`);
  args.push("-filter_complex", f.join(";"), "-map", "[vout]", "-map", "[aout]", "-t", String(total),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-maxrate", "10M", "-bufsize", "20M", "-profile:v", "high", "-pix_fmt", "yuv420p", "-r", String(fps),
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out);
  await run(ffmpegPath(), args);

  // 6b. The one-pass loudness filter can miss its target on a video with long quiet stretches. Then only the sound is made again: the pictures are copied as they are.
  const first = await probe(out); let soundFixed = null;
  if (first.loudnessLufs !== null && Math.abs(first.loudnessLufs + 14) > 1) {
    await step("correct the sound level");
    const fixed = path.join(outDir, `${board.id}.sound.mp4`), gain = -14 - first.loudnessLufs;
    await run(ffmpegPath(), ["-y", "-hide_banner", "-v", "error", "-i", out, "-c:v", "copy", "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=0.794:level=disabled,aresample=48000`, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", fixed]);
    const after = await probe(fixed);
    if (after.loudnessLufs !== null && Math.abs(after.loudnessLufs + 14) < Math.abs(first.loudnessLufs + 14)) { await rename(fixed, out); soundFixed = { from: first.loudnessLufs, to: after.loudnessLufs }; }
  }

  // 7. thumbnail + checks
  const thumb = path.join(outDir, `${board.id}.jpg`);
  await run(ffmpegPath(), ["-y", "-v", "error", "-ss", String(board.thumbAt ?? Math.min(total - 0.5, tl[0].dur * 0.85)), "-i", out, "-frames:v", "1", "-vf", "scale=720:-2", "-q:v", "3", thumb]);
  const pr = await probe(out);
  const timing = {};
  marks.forEach(([m, at], i) => { timing[m] = +((timing[m] || 0) + ((marks[i + 1]?.[1] ?? Date.now()) - at) / 1000).toFixed(1); });
  timing.total = +((Date.now() - t0) / 1000).toFixed(1);
  const report = {
    timing, lang, looks: [...new Set(board.scenes.map((x) => x.type))],
    id: board.id, title: board.title, label: board.label, reference: board.reference ?? null,
    file: path.basename(out), duration: total, probe: pr,
    scenes: tl.map((x) => ({ n: x.i + 1, type: x.s.type, start: x.start, dur: x.dur, transitionOut: x.transition, narration: x.vo ? { text: x.s.vo, spoken: x.vo.say, seconds: x.vo.dur, heardBack: x.vo.heard, wordErrorRate: x.vo.wer, letterErrorRate: x.vo.ler } : null })),
    narration: { ...nar.engine, worstWordErrorRate: Math.max(0, ...nar.lines.map((l) => l.wer)), worstLetterErrorRate: Math.max(0, ...nar.lines.map((l) => l.ler)) },
    music: { bpm, mood: board.music?.mood, source: "synthesised locally (python/audio.py)", sceneChangesOnHalfBeat: true },
    sfxCues: cues.length,
    repaired: { narrationLinesSpokenAgain: nar.lines.filter((l) => l.takes > 1).length, soundLevel: soundFixed },
    qc: {
      resolution: pr.video?.width === 1080 && pr.video?.height === 1920,
      hasAudio: !!pr.audio,
      lengthOk: Math.abs((pr.duration ?? 0) - total) < 0.25,
      loudnessOk: pr.loudnessLufs !== null && Math.abs(pr.loudnessLufs + 14) <= 1.5,
      narrationOk: nar.lines.every((l) => l.ler <= 0.1),
    },
  };
  // The finished file is looked at as a phone shows it: how tall its words are, how long it stands still, how much is empty, how long it is silent.
  // A machine without OpenCV or Tesseract reports "not measured" and the check says so; it is never counted as passed.
  report.look = await lookAtVideo(out);
  for (const k of ["readable", "moving", "filled", "paced"]) { const v = report.look?.verdicts?.[k]; if (v === false) report.qc[k] = false; else if (v === true) report.qc[k] = true; }
  report.qc.passed = Object.values(report.qc).every(Boolean);
  await writeFile(path.join(outDir, "report.json"), JSON.stringify(report, null, 2));
  return report;
}

export async function loadBoard(file) { return JSON.parse(await readFile(file, "utf8")); }

/** What a phone viewer would meet in a finished video: word sizes, stillness, empty space, silence. Rules "look-1" in python/look.py. */
export async function lookAtVideo(file) {
  return run(process.env.CREATIVE_PYTHON || "python3", [path.join(PY, "look.py"), file], { env: { FFMPEG_PATH: ffmpegPath() } }).then((r) => JSON.parse(r.out)).catch((e) => ({ error: String(e.message || e).slice(0, 200) }));
}
