import { test } from "node:test";
import assert from "node:assert/strict";
import { compileBoard, PRESETS } from "./presets.mjs";
import { buildAss, groupWords } from "./subtitles.mjs";
import { api } from "./worker.mjs";
import { analyse } from "./analyse.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ffmpegPath, openStage } from "./capture.mjs";

const grey = (jpg) => spawnSync(ffmpegPath(), ["-v", "error", "-f", "mjpeg", "-i", "-", "-vf", "scale=270:480,format=gray", "-f", "rawvideo", "-"], { input: jpg }).stdout;
/** Mean difference of two pictures, 0 to 255. Text smoothing alone gives about 0.02. */
const diff = (a, b) => { const x = grey(a), y = grey(b); let n = 0; for (let i = 0; i < x.length; i++) n += Math.abs(x[i] - y[i]); assert.equal(x.length, 270 * 480); return n / x.length; };

const shots = { desktop: { src: "data:image/gif;base64,R0lGODlhAQABAAAAACw=", width: 1280 }, mobile: { src: "data:image/gif;base64,R0lGODlhAQABAAAAACw=", width: 390 } };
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
  assert.throws(() => compileBoard(beats([{ beat: "my_site_tour", say: "x" }]), { id: "x" }), /recording/);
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
  const st = await openStage();
  try {
    for (const name of Object.keys(PRESETS)) {
      const s = compileBoard(beats([{ beat: name, say: "Prova di scena" }]), { id: "x", shots }).scenes[0];
      const { cues } = await st.setup({ type: s.type, dur: s.dur, params: s.params, overlay: s.overlay && { end: s.dur, ...s.overlay }, camera: s.camera, t0: 0, bg: s.bg });
      assert.ok(cues.every((c) => c.t >= 0 && c.t <= s.dur), name);
      const a = await st.frame(s.dur * 0.6), b0 = await st.frame(s.dur * 0.2), b = await st.frame(s.dur * 0.6);
      const moved = diff(a, b0), same = diff(a, b);
      assert.ok(moved > 0.3, `${name} moves (${moved})`); assert.ok(same < 0.1, `${name} is repeatable (${same})`);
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
