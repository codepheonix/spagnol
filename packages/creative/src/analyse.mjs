// Runs python/analyse.py on a file and tiles the shots' keyframes into one contact sheet.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ffmpegPath } from "./capture.mjs";

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../python/analyse.py");
function run(cmd, args, signal) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { env: { ...process.env, FFMPEG_PATH: ffmpegPath() }, stdio: ["ignore", "pipe", "pipe"], signal });
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
    p.on("error", rej); p.on("close", (c) => (c === 0 ? res(out) : rej(new Error(`${path.basename(cmd)} exited ${c}: ${err.slice(-800)}`))));
  });
}
export async function analyse(file, outDir, { signal } = {}) {
  await mkdir(outDir, { recursive: true });
  const report = JSON.parse(await run(process.env.CREATIVE_PYTHON || "python3", [script, path.resolve(file), outDir], signal));
  const n = report.observed.shots.filter((s) => s.keyframe).length;
  let sheet = null;
  if (n) {
    sheet = path.join(outDir, "sheet.jpg");
    const cols = Math.min(6, n), rows = Math.min(5, Math.ceil(n / cols));
    await run(ffmpegPath(), ["-y", "-v", "error", "-start_number", "1", "-i", path.join(outDir, "shot%d.jpg"), "-vf", `scale=200:-2,tile=${cols}x${rows}:padding=6`, "-frames:v", "1", "-update", "1", sheet], signal);
  }
  return { report, sheet };
}
