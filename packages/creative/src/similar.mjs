// Fingerprints of frames sampled along a video (a 9x8 grey picture, each pixel compared with its neighbour: 64 bits).
// Two videos that share a stage give near-identical fingerprints even when the words and colours differ.
import { spawn } from "node:child_process";
import { ffmpegPath } from "./capture.mjs";

export function fingerprints(file, { every = 1 } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath(), ["-v", "error", "-i", file, "-vf", `fps=1/${every},scale=9:8:flags=area,format=gray`, "-f", "rawvideo", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    const chunks = []; let err = "";
    p.stdout.on("data", (d) => chunks.push(d)); p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (c) => {
      if (c !== 0) return reject(new Error(`ffmpeg ${c}: ${err.slice(-300)}`));
      const buf = Buffer.concat(chunks), out = [];
      for (let o = 0; o + 72 <= buf.length; o += 72) {
        let hex = "";
        for (let y = 0; y < 8; y++) { let byte = 0; for (let x = 0; x < 8; x++) byte = (byte << 1) | (buf[o + y * 9 + x] > buf[o + y * 9 + x + 1] ? 1 : 0); hex += byte.toString(16).padStart(2, "0"); }
        out.push(hex);
      }
      resolve(out);
    });
  });
}
/** 0 = nothing alike, 1 = the same pictures in the same order. Unrelated pictures agree on about half their bits, so the scale starts there. */
export function similarity(a, b) {
  const n = Math.min(a.length, b.length); if (!n) return 0;
  const bits = (x, y) => { let d = 0; for (let i = 0; i < 16; i++) { let v = parseInt(x[i], 16) ^ parseInt(y[i], 16); while (v) { d += v & 1; v >>= 1; } } return d; };
  let sum = 0;
  for (let i = 0; i < n; i++) sum += 1 - bits(a[Math.floor((i * a.length) / n)], b[Math.floor((i * b.length) / n)]) / 64;
  return +Math.max(0, (sum / n - 0.5) * 2).toFixed(3);
}
