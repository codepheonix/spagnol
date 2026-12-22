#!/usr/bin/env node
// node src/cli.mjs <storyboard.json> [outDir]          renders the video
// node src/cli.mjs --stills <storyboard.json> [outDir] films three stills per scene (quick look)
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { render, loadBoard } from "./pipeline.mjs";
import { openStage } from "./capture.mjs";

const args = process.argv.slice(2);
const stills = args[0] === "--stills";
if (stills) args.shift();
const board = await loadBoard(args[0]);
const outDir = path.resolve(args[1] || `out/${board.id}`);
const modelDir = process.env.CREATIVE_MODEL_DIR || path.join(process.env.HOME || ".", ".cache/igerald-creative/kokoro");

if (stills) {
  await mkdir(outDir, { recursive: true });
  const st = await openStage();
  let t0 = 0;
  for (const [i, s] of board.scenes.entries()) {
    await st.setup({ type: s.type, dur: s.dur, params: s.params, overlay: s.overlay ? { end: s.dur, ...s.overlay } : undefined, camera: s.camera, t0 });
    for (const f of s.stills || [0.35, 0.6, 0.92]) await writeFile(path.join(outDir, `s${i + 1}-${Math.round(f * 100)}.jpg`), await st.frame(f * s.dur, 80));
    t0 += s.dur;
  }
  if (st.errors.length) console.error(st.errors.join("\n"));
  await st.close();
} else {
  const t = Date.now();
  const rep = await render(board, { outDir, modelDir, log: (m) => console.error(`[${((Date.now() - t) / 1000).toFixed(0)}s] ${m}`) });
  console.log(JSON.stringify({ file: path.join(outDir, rep.file), duration: rep.duration, qc: rep.qc, probe: rep.probe, worstWer: rep.narration.worstWordErrorRate }, null, 2));
}
