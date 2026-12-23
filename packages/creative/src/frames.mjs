// Turns a real clip, or a live visit to a website, into the numbered pictures a scene plays back.
import { spawn } from "node:child_process";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { ffmpegPath } from "./capture.mjs";

const SIZE = { full: [1160, 2040], phone: [876, 1856], laptop: [1344, 834], window: [1280, 800] };
const ff = (args) => new Promise((res, rej) => { const p = spawn(ffmpegPath(), ["-y", "-hide_banner", ...args], { stdio: ["ignore", "ignore", "pipe"] }); let e = ""; p.stderr.on("data", (d) => (e += d)); p.on("error", rej); p.on("close", (c) => (c === 0 ? res(e) : rej(new Error(`ffmpeg ${c}: ${e.slice(-500)}`)))); });

/** Cuts, fills the frame, and evens out light. A clip that is a little short is slowed (at most to two thirds speed), then holds its last picture. */
export async function clipFrames(file, dir, { start = 0, dur, frame = "full", fps = 30 }) {
  await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
  const info = await ff(["-i", file, "-frames:v", "1", "-f", "null", "-"]), m = info.match(/Duration: (\d+):(\d+):([\d.]+)/), len = m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : dur;
  const from = Math.max(0, Math.min(start, Math.max(0, len - dur))), slow = Math.min(1.5, Math.max(1, dur / Math.max(0.5, len - from))), [w, h] = SIZE[frame] ?? SIZE.full, n = Math.round(dur * fps);
  await ff(["-ss", String(from), "-i", file, "-an", "-vf", `setpts=${slow.toFixed(4)}*(PTS-STARTPTS),fps=${fps},scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},setsar=1,tpad=stop_mode=clone:stop_duration=${dur}`, "-frames:v", String(n), "-q:v", "3", "-start_number", "1", path.join(dir, "%04d.jpg")]);
  const got = (await readdir(dir)).filter((x) => x.endsWith(".jpg")).length;
  if (got < n) throw new Error(`The clip gave ${got} of ${n} pictures.`);
  return n;
}

/**
 * A stretch of a screen recording for a lesson: from..to seconds of the file, played in `dur` seconds. When the
 * stretch is longer than the scene it plays faster (the scene says so); when shorter it plays at its own speed
 * and then holds its last picture. A still picture is simply held. Pictures keep the recording's own shape.
 */
export async function demoFrames(file, dir, { from = 0, to, dur, fps = 30, still = false }) {
  await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
  const n = Math.round(dur * fps), speed = still ? 1 : Math.max(1, (to - from) / dur);
  const vf = `${still ? "" : `setpts=(PTS-STARTPTS)/${speed.toFixed(5)},`}fps=${fps},tpad=stop_mode=clone:stop_duration=${Math.ceil(dur) + 1},setsar=1`;
  await ff([...(still ? ["-loop", "1", "-t", String(dur + 1)] : ["-ss", String(from), "-t", String(to - from)]), "-i", file, "-an", "-vf", vf, "-frames:v", String(n), "-q:v", "2", "-start_number", "1", path.join(dir, "%04d.jpg")]);
  const got = (await readdir(dir)).filter((x) => x.endsWith(".jpg")).length;
  if (got < n) throw new Error(`The recording gave ${got} of ${n} pictures.`);
  return { count: n, speed };
}

/** Visits the workspace's own public website and films it while it scrolls, as a visitor would see it. */
export async function siteFrames(url, dir, { kind = "desktop", dur, fps = 30 }) {
  const u = new URL(url);
  if (u.protocol !== "https:" || /^(localhost|\[|\d+\.\d+\.\d+\.\d+$)/.test(u.hostname) || !u.hostname.includes(".")) throw new Error("The workspace's website must be a public https address.");
  await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
  const { chromium, devices } = await import("playwright-core"), exe = process.env.CREATIVE_CHROME_PATH;
  const b = await chromium.launch({ executablePath: exe, channel: exe ? undefined : process.env.CREATIVE_CHROME_CHANNEL || "chrome" });
  try {
    const { defaultBrowserType: _, ...phone } = devices["iPhone 13"];
    const c = await b.newContext(kind === "desktop" ? { viewport: { width: 1280, height: 794 }, deviceScaleFactor: 1.25, locale: "it-IT" } : { ...phone, viewport: { width: 390, height: 826 }, deviceScaleFactor: 2, locale: "it-IT" });
    const p = await c.newPage(), r = await p.goto(u.href, { waitUntil: "load", timeout: 45_000 });
    if (!r?.ok()) throw new Error(`The website answered ${r?.status() ?? "nothing"}.`);
    await p.waitForTimeout(1500);
    // A cookie notice would cover the page. Only "refuse" is ever pressed; with no such button the notice stays.
    const no = p.getByRole("button", { name: /^(rifiuta|reject|decline|refuse|nega|solo (i )?necessari|only necessary|necessary only)/i }).first();
    if (await no.isVisible().catch(() => false)) { await no.click({ timeout: 3000 }).catch(() => undefined); await p.waitForTimeout(600); }
    const max = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight), n = Math.round(dur * fps), far = Math.min(max, (kind === "desktop" ? 150 : 190) * dur), ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
    // Load what appears on scroll before filming, then start from the top.
    for (let y = 0; y <= far; y += 500) { await p.evaluate((v) => window.scrollTo({ top: v, behavior: "instant" }), y); await p.waitForTimeout(120); }
    await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" })); await p.waitForTimeout(400);
    for (let i = 0; i < n; i++) {
      const x = Math.min(1, Math.max(0, (i / fps - 0.7) / Math.max(0.5, dur - 1.1)));
      await p.evaluate((v) => window.scrollTo({ top: v, behavior: "instant" }), far * ease(x));
      await writeFile(path.join(dir, `${String(i + 1).padStart(4, "0")}.jpg`), await p.screenshot({ type: "jpeg", quality: 84 }));
    }
    return n;
  } finally { await b.close(); }
}
