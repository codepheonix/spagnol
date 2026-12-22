// Films stage.html scenes frame by frame: the page's clock is stepped, each frame is a JPEG
// screenshot piped straight into FFmpeg. Runs on the local creative worker (needs Chromium).
import http from "node:http";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const SCENES_DIR = path.resolve(here, "../scenes");
const require = createRequire(import.meta.url);

export function ffmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  for (const from of [here, path.resolve(here, "../../core")]) {
    try { return require(require.resolve("ffmpeg-static", { paths: [from] })); } catch { /* next */ }
  }
  return "ffmpeg";
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".jpg": "image/jpeg" };
/** Serves the scenes folder on 127.0.0.1 only (ES modules do not load from file://). */
export function serveScenes(framesDir) {
  return new Promise((resolve) => {
    const srv = http.createServer(async (req, res) => {
      const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "") || "stage.html";
      // "f/…" are the pictures of real clips, taken from this video's own work folder.
      const clip = framesDir && rel.startsWith("f/"), root = clip ? path.resolve(framesDir) : SCENES_DIR;
      const file = path.resolve(root, clip ? rel.slice(2) : rel);
      if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
      let body;
      try { body = await readFile(file); } catch { res.writeHead(404).end(); return; }
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }).end(body);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${srv.address().port}/stage.html`, close: () => srv.close() }));
  });
}

export async function openStage(framesDir) {
  const { chromium } = await import("playwright-core");
  const exe = process.env.CREATIVE_CHROME_PATH || undefined;
  const browser = await chromium.launch({ executablePath: exe, channel: exe ? undefined : (process.env.CREATIVE_CHROME_CHANNEL || "chrome"), args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--font-render-hinting=none", "--force-color-profile=srgb"] }); // 3D scenes are drawn by the processor: no graphics card is assumed wherever the worker runs
  const srv = await serveScenes(framesDir);
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(srv.url);
  await page.waitForFunction(() => window.__ready === true);
  await page.evaluate(() => document.fonts.ready);
  const cdp = await page.context().newCDPSession(page);
  return {
    page, errors,
    async setup(spec) { return page.evaluate((s) => window.__setup(s), spec); },
    async frame(t, quality = 90) {
      await page.evaluate((x) => window.__frame(x), t);
      const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality, optimizeForSpeed: true, captureBeyondViewport: false });
      return Buffer.from(data, "base64");
    },
    async close() { await browser.close(); srv.close(); },
  };
}

/** Films one scene into an H.264 clip (no audio). Returns the scene's sound cues. */
export async function filmScene(stage, spec, outFile, { fps = 30, crf = 18 } = {}) {
  const { cues } = await stage.setup(spec);
  const frames = Math.round(spec.dur * fps);
  const ff = spawn(ffmpegPath(), ["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", String(crf), "-pix_fmt", "yuv420p", "-r", String(fps), outFile], { stdio: ["pipe", "ignore", "pipe"] });
  let err = ""; ff.stderr.on("data", (d) => (err += d));
  const done = new Promise((res, rej) => ff.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg ${c}: ${err.slice(-400)}`)))));
  for (let i = 0; i < frames; i++) {
    const buf = await stage.frame(i / fps);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await done;
  if (stage.errors.length) throw new Error(`scene ${spec.type}: ${stage.errors.join("; ")}`);
  return { cues, frames };
}
