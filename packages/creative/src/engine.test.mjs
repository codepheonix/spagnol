import { test } from "node:test";
import assert from "node:assert/strict";
import { compileBoard, PRESETS, TECH_SAMPLE, checkTech } from "./presets.mjs";
import { buildAss, groupWords } from "./subtitles.mjs";
import { api, askLocal } from "./worker.mjs";
import { createServer } from "node:http";
import { analyse } from "./analyse.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ffmpegPath, openStage } from "./capture.mjs";
import { clipFrames, demoFrames, siteFrames } from "./frames.mjs";

const grey = (jpg) => spawnSync(ffmpegPath(), ["-v", "error", "-f", "mjpeg", "-i", "-", "-vf", "scale=270:480,format=gray", "-f", "rawvideo", "-"], { input: jpg }).stdout;
/** Mean difference of two pictures, 0 to 255. Text smoothing alone gives about 0.02. */
const diff = (a, b) => { const x = grey(a), y = grey(b); let n = 0; for (let i = 0; i < x.length; i++) n += Math.abs(x[i] - y[i]); assert.equal(x.length, 270 * 480); return n / x.length; };

const beats = (list) => ({ title: "t", voice: "if_sara", speed: 1, mood: "uplift", bpm: 100, keywords: [], beats: list });

test("a plan's words replace the demonstration's words, and the originals stay untouched", () => {
  const before = JSON.stringify(PRESETS);
  const b = compileBoard(beats([
    { beat: "hook_search", say: "Chi ti cerca, ti trova?", emphasis: ["trova"] },
    { beat: "slow_site", say: "No.", labels: ["Troppo lento"] },
    { beat: "chat", say: "Risponde.", chat: ["Ciao", "Buongiorno!", "Info?", "Certo, ecco."] },
    { beat: "end_card", say: "Scrivici.", line: "Parliamone", button: "Scrivi ora" },
  ]), { id: "x" });
  assert.equal(b.scenes[0].overlay.text, "Chi ti cerca, ti trova?"); assert.deepEqual(b.scenes[0].overlay.emphasis, ["trova"]);
  assert.equal(b.scenes[1].params.caption.text, "Troppo lento"); assert.equal(b.scenes[1].say, undefined);
  assert.deepEqual(b.scenes[2].params.script.filter((m) => ["me", "bot"].includes(m.kind)).map((m) => m.text), ["Ciao", "Buongiorno!", "Info?", "Certo, ecco."]);
  assert.equal(b.scenes[3].params.button, "Scrivi ora");
  assert.equal(JSON.stringify(PRESETS), before);
});

test("the workspace's own site needs a recording", () => {
  assert.throws(() => compileBoard(beats([{ beat: "my_site_tour", say: "x" }]), { id: "x" }), /no website is saved/);
});

test("a clip is cut to the scene's length, and only a public https website is visited", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "igerald-cut-")), film = path.join(dir, "short.mp4");
  assert.equal(spawnSync(ffmpegPath(), ["-y", "-v", "error", "-f", "lavfi", "-t", "1", "-i", "testsrc2=s=320x180:r=25", "-pix_fmt", "yuv420p", film]).status, 0);
  assert.equal(await clipFrames(film, path.join(dir, "f"), { start: 0.9, dur: 2, frame: "phone" }), 60);
  for (const u of ["http://igerald.it", "https://localhost", "https://192.168.1.1", "https://router"]) await assert.rejects(siteFrames(u, path.join(dir, "s"), { dur: 1 }), /public https/);
});

test("the local model is asked on the worker's own machine only, with the schema, and an older server gets its spelling", async () => {
  const seen = [];
  const srv = createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
    const body = JSON.parse(b); seen.push(body);
    if (body.response_format?.type === "json_schema") { res.writeHead(500, { "content-type": "application/json" }); res.end(JSON.stringify({ error: { message: "validation error: ('body', 'response_format', 'type')" } })); return; }
    res.writeHead(200, { "content-type": "text/event-stream" });
    for (const piece of ['{"variants"', ":[]}"]) res.write(`data: ${JSON.stringify({ model: "test-model", choices: [{ delta: { content: piece } }] })}\n\n`);
    res.end("data: [DONE]\n\n");
  }); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const old = process.env.IGERALD_LLM_URL;
  try {
    process.env.IGERALD_LLM_URL = `http://127.0.0.1:${srv.address().port}/v1`;
    const r = await askLocal({ system: "s", user: "u", schema: { type: "object" }, maxTokens: 50 });
    assert.deepEqual(r, { text: '{"variants":[]}', model: "test-model" });
    assert.equal(seen.length, 2); assert.deepEqual(seen[1].response_format, { type: "json_object", schema: { type: "object" } });
    assert.deepEqual(seen[0].messages.map((m) => m.role), ["system", "user"]);
    for (const far of ["https://api.example.com/v1", "http://192.168.1.20:11434/v1", "http://127.0.0.1.evil.example/v1"]) { process.env.IGERALD_LLM_URL = far; await assert.rejects(askLocal({ system: "s", user: "u" }), /on this machine/); }
  } finally { if (old === undefined) delete process.env.IGERALD_LLM_URL; else process.env.IGERALD_LLM_URL = old; srv.close(); }
});

test("subtitles: short groups, no injected style tags", () => {
  const w = "Il tuo sito è lento, davvero lento".split(" ").map((x, i) => ({ w: x, s: i * 0.3, e: i * 0.3 + 0.25 }));
  assert.ok(groupWords(w).every((g) => g.length <= 3));
  const ass = buildAss({ lines: [{ words: [{ w: "{\\b1}ciao", s: 0, e: 1 }] }], duration: 2, label: "L" });
  assert.ok(!ass.includes("{\\b1}"));
});

test("the worker's token only travels over https", () => {
  assert.throws(() => api("http://example.com", "igw_x"), /https/);
  assert.ok(api("http://127.0.0.1:3000", "igw_x"));
});

test("every beat really draws, with no page error, and the same moment twice looks the same", { skip: spawnSync("google-chrome", ["--version"]).status !== 0 && "Chrome is not installed here" }, async () => {
  // Real clips and website visits both reach the scene as numbered pictures; here they come from a test film.
  const dir = mkdtempSync(path.join(tmpdir(), "igerald-clip-")), film = path.join(dir, "film.mp4");
  assert.equal(spawnSync(ffmpegPath(), ["-y", "-v", "error", "-f", "lavfi", "-t", "3", "-i", "testsrc2=s=640x360:r=25", "-pix_fmt", "yuv420p", film]).status, 0);
  const count = {}; for (const frame of ["full", "phone", "laptop"]) count[frame] = await clipFrames(film, path.join(dir, frame), { dur: 3.6, frame });
  const st = await openStage(dir);
  try {
    for (const name of Object.keys(PRESETS)) {
      // the lesson scenes carry their own facts: where on the recording, what the card and the table say
      const lesson = { demo: { size: [640, 360], from: 0, to: 3, focus: [200, 120, 240, 120], clicks: [{ at: 1.2, x: 320, y: 180 }], chip: "Click “Download”", n: "2" }, card: { kind: "limit", kicker: "Good to know", heading: "It is slow on small computers", lines: ["About a minute for one answer"] }, check: { heading: "Checked against the document", cols: ["Field", "Document", "Answer"], rows: [{ label: "Total", want: "€ 1.240,00", got: "€ 1.240,00", ok: true }, { label: "Date", want: "12 March", got: "21 March", ok: false }] }, lesson_end: { line: "Choosing a suitable model", url: "example.com" } }[name] || {};
      const s = compileBoard(beats([{ beat: name, say: "Prova di scena", labels: ["Arriva la domanda", "Il modello risponde"], ...lesson, ...(TECH_SAMPLE[name] ? { data: TECH_SAMPLE[name] } : {}) }]), { id: "x", websiteUrl: "https://example.com", footage: { 0: { file: film } } }).scenes[0];
      if (s.type === "clip") { const { frame, labels } = s.params; s.params = { frame, labels, dir: frame, count: count[frame] }; }
      if (s.type === "demo") {
        const { file, from, to, clicks, ...rest } = s.params, got = await demoFrames(file, path.join(dir, "demo"), { from, to, dur: s.dur, fps: 30 });
        s.params = { ...rest, dir: "demo", count: got.count, speed: got.speed, clicks: clicks.map((c) => ({ x: c.x, y: c.y, t: (c.at - from) / got.speed })) };
      }
      const { cues } = await st.setup({ type: s.type, dur: s.dur, params: s.params, overlay: s.overlay && { end: s.dur, ...s.overlay }, camera: s.camera, t0: 0, bg: s.bg });
      assert.ok(cues.every((c) => c.t >= 0 && c.t <= s.dur), name);
      const a = await st.frame(s.dur * 0.6), b0 = await st.frame(s.dur * 0.2), b = await st.frame(s.dur * 0.6);
      const moved = diff(a, b0), same = diff(a, b);
      assert.ok(moved > 0.3, `${name} moves (${moved})`); assert.ok(same < 0.1, `${name} is repeatable (${same})`);
    }
    assert.deepEqual(st.errors, []);
  } finally { await st.close(); }
});

test("a large number heard as digits is the same speech, and a wrong number is not", { skip: spawnSync("python3", ["-c", "import numpy, soundfile"]).status !== 0 && "the worker's Python packages are not installed here" }, () => {
  const r = spawnSync("python3", ["-c", `
import json, sys; sys.path.insert(0, "python")
from narrate import in_words as w, letters
print(json.dumps([letters(w(a, l), w(b, l)) for a, b, l in [
  ("almeno sessantaquattromila token", "almeno 64 .000 token", "it"), ("quattromilanovantasei", "4.096", "it"), ("four thousand and ninety-six", "4,096", "en"), ("quattro, otto", "4, 8", "it"),
  ("almeno sessantaquattromila token", "almeno 46 .000 token", "it")]]))`], { cwd: path.join(import.meta.dirname, "..") });
  const d = JSON.parse(String(r.stdout)); assert.ok(d.slice(0, 4).every((x) => x < 0.05), String(d)); assert.ok(d[4] > 0.1, String(d));
});

test("a technical scene that stays up for fifteen seconds never stands still for more than five", { skip: spawnSync("google-chrome", ["--version"]).status !== 0 && "Chrome is not installed here" }, async () => {
  const st = await openStage(mkdtempSync(path.join(tmpdir(), "igerald-still-")));
  try {
    const cases = [...Object.entries(TECH_SAMPLE), ["tech_memory", { title: "A small window is almost full", total: 4096, unit: "tokens", parts: [{ label: "Instructions and tools, low end", value: 4000 }], source: "Documentation", evidence: "published" }]];
    for (const [name, data] of cases) {
      const s = compileBoard(beats([{ beat: name, say: "Prova di scena", data }]), { id: "x", websiteUrl: "https://example.com" }).scenes[0], dur = 15;
      await st.setup({ type: s.type, dur, params: s.params, overlay: undefined, camera: s.camera, t0: 0, bg: s.bg });
      // The picture is compared whole, second by second; the limit is look.py's own (0.35 over the part above the subtitles, which is under half of the picture).
      let prev = await st.frame(0.5), still = 0, longest = 0; for (let t = 1.5; t < dur - 0.2; t += 1) { const f = await st.frame(t); still = diff(f, prev) < 0.17 ? still + 1 : 0; longest = Math.max(longest, still); prev = f; }
      if (process.env.SHOW) console.log(name, longest);
      assert.ok(longest <= 5, `${name} stands still for ${longest} s`);
    }
    assert.deepEqual(st.errors, []);
  } finally { await st.close(); }
});

test("scene changes are found where they really are: hard cuts and a soft transition", { skip: spawnSync("python3", ["-c", "import scenedetect, cv2, numpy, faster_whisper"]).status !== 0 && "the worker's Python packages are not installed here" }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "igerald-cuts-")), file = path.join(dir, "known.mp4");
  // 0 to 1.5 | cut | to 3.0 | cut | to 3.8 | cut | to 6 with a 0.4 s dissolve starting at 5.6 | to 8
  const src = ["mandelbrot=s=270x480:r=30", "color=c=0x203060:s=270x480:r=30", "testsrc2=s=270x480:r=30", "color=c=0x9a5a20:s=270x480:r=30", "color=c=0x208040:s=270x480:r=30"], len = [1.5, 1.5, 0.8, 2.2, 2.4];
  const r = spawnSync(ffmpegPath(), ["-y", "-v", "error", ...src.flatMap((x, i) => ["-f", "lavfi", "-t", String(len[i]), "-i", x]), "-filter_complex", `${src.map((_, i) => `[${i}:v]format=yuv420p,settb=1/30[v${i}]`).join(";")};[v0][v1][v2][v3]concat=n=4:v=1:a=0,settb=1/30[a];[a][v4]xfade=duration=0.4:offset=5.6[o]`, "-map", "[o]", "-pix_fmt", "yuv420p", file]);
  assert.equal(r.status, 0, String(r.stderr));
  const { report } = await analyse(file, path.join(dir, "out"));
  const at = report.observed.shots.slice(1).map((s) => s.start);
  assert.equal(at.length, 4, `found ${at}`);
  [1.5, 3.0, 3.8, 5.8].forEach((t, i) => assert.ok(Math.abs(at[i] - t) < 0.35, `${at[i]} should be near ${t}`));
  assert.equal(report.observed.speech, null); assert.ok(report.structure.shots === 5);
});

test("frame fingerprints tell two different pictures apart and recognise the same one", async () => {
  const { similarity } = await import("./similar.mjs");
  const a = ["ffff0000ffff0000", "00ff00ff00ff00ff"], b = ["0000ffff0000ffff", "ff00ff00ff00ff00"];
  assert.equal(similarity(a, a), 1);
  assert.equal(similarity(a, b), 0);
  assert.equal(similarity([], a), 0);
});

test("subtitles take their place, size and accent from the storyboard", async () => {
  const { buildAss } = await import("./subtitles.mjs");
  const ass = buildAss({ lines: [{ words: [{ w: "Three", s: 0, e: 0.4 }, { w: "models.", s: 0.4, e: 0.9 }] }], duration: 2, subBottom: 1800, size: 78, accent: "FF7A1A" });
  assert.match(ass, /Style: Sub,Poppins ExtraBold,78,/);
  assert.match(ass, /,60,60,120,1\n/);            // 1920 - 1800: the words sit in the band kept free for them
  assert.match(ass, /\\c&H001A7AFF&/);            // the accent, written blue-green-red as the format wants
});

test("a technical scene is refused when a figure has no source, and drawn only from what it is given", () => {
  assert.throws(() => checkTech("tech_bars", { rows: [{ label: "A", value: 1 }, { label: "B", value: 2 }] }), /source of its figures/);
  assert.throws(() => checkTech("tech_bars", { rows: [{ label: "A", value: 1 }, { label: "B", value: 2 }], source: "somewhere", evidence: "concept" }), /measured, published or documented/);
  assert.throws(() => checkTech("tech_tokens", { prompt: "a", answer: "b", speed: 40 }), /measured speed with its source/);
  assert.throws(() => checkTech("tech_moe", { experts: 8, active: 2, stored: "35B" }), /source of the parameter counts/);
  assert.throws(() => checkTech("tech_flow", { nodes: [{ label: "only one" }] }), /2 to 7 boxes/);
  for (const [beat, d] of Object.entries(TECH_SAMPLE)) assert.doesNotThrow(() => checkTech(beat, d), beat);
  const s = compileBoard({ title: "t", voice: "am_michael", speed: 1, bpm: 100, mood: "night", keywords: [], lang: "it", beats: [{ beat: "tech_bars", say: "Tre modelli.", data: TECH_SAMPLE.tech_bars }] }, { id: "x" }).scenes[0];
  assert.equal(s.type, "tech_bars"); assert.equal(s.params.lang, "it"); assert.equal(s.params.rows[2].value, 2.65);
});
