#!/usr/bin/env node
// iGerald local creative worker. Signs in with its own token, claims one job at a time over HTTPS,
// reports progress and uploads the result. It opens no port and needs no inbound access.
//   IGERALD_URL=https://… IGERALD_WORKER_TOKEN=igw_… node src/worker.mjs [--once]
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, stat, statfs, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { render } from "./pipeline.mjs";
import { compileBoard } from "./presets.mjs";
import { analyse } from "./analyse.mjs";

const VERSION = "0.1.0";
class Stopped extends Error {}

export function api(base, token) {
  const root = base.replace(/\/$/, "");
  if (!/^https:\/\//.test(root) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(root)) throw new Error("IGERALD_URL must start with https://");
  const headers = { authorization: `Bearer ${token}` };
  const call = async (p, body) => {
    const r = await fetch(`${root}/api/worker${p}`, { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(60_000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || `HTTP ${r.status}`), { status: r.status, code: d.code });
    return d;
  };
  return {
    claim: (b) => call("/claim", b),
    progress: (id, b) => call(`/jobs/${id}/progress`, b),
    complete: (id, b) => call(`/jobs/${id}/complete`, b),
    fail: (id, b) => call(`/jobs/${id}/fail`, b),
    async input(id, file) {
      const r = await fetch(`${root}/api/worker/jobs/${id}/input`, { headers, signal: AbortSignal.timeout(300_000) });
      if (!r.ok) throw new Error(`The file could not be fetched (HTTP ${r.status}).`);
      await writeFile(file, Buffer.from(await r.arrayBuffer()));
    },
    async upload(id, file, mimeType) {
      const bytes = await readFile(file);
      const { mediaId, uploadUrl } = await call(`/jobs/${id}/upload`, { filename: path.basename(file), mimeType, sizeBytes: bytes.length });
      const own = !uploadUrl; // the token goes to iGerald only, never to a storage address
      const r = await fetch(uploadUrl ?? `${root}/api/worker/jobs/${id}/upload?mediaId=${mediaId}`, { method: "PUT", headers: { "content-type": mimeType, ...(own ? headers : {}) }, body: bytes, signal: AbortSignal.timeout(600_000) });
      if (!r.ok) throw new Error(`Upload failed (HTTP ${r.status}).`);
      return mediaId;
    },
  };
}

let gpu;
export async function machineStats(dir = os.tmpdir()) {
  if (gpu === undefined) { gpu = null; for (const [c, a, re] of [["rocminfo", [], /Marketing Name:\s+(.*(?:Radeon|Instinct).*)/], ["nvidia-smi", ["--query-gpu=name", "--format=csv,noheader"], /(.+)/]]) { try { gpu = execFileSync(c, a, { timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).toString().match(re)?.[1]?.trim() ?? null; if (gpu) break; } catch { /* not installed */ } } }
  const d = await statfs(dir).catch(() => null), gb = (x) => +(x / 2 ** 30).toFixed(1);
  return { cpu: +Math.min(100, (os.loadavg()[0] / os.cpus().length) * 100).toFixed(0), memUsedGb: gb(os.totalmem() - os.freemem()), memTotalGb: gb(os.totalmem()), diskFreeGb: d ? gb(d.bavail * d.bsize) : null, platform: `${os.platform()} ${os.arch()}, ${os.cpus().length} threads`.slice(0, 80), gpu, version: VERSION };
}

/** A real recording of the workspace's own website: one tall picture per device, scrolled in the scene. */
async function recordSite(url, kinds) {
  const u = new URL(url);
  if (u.protocol !== "https:" || /^(localhost|\[|\d+\.\d+\.\d+\.\d+$)/.test(u.hostname) || !u.hostname.includes(".")) throw new Error("The workspace's website must be a public https address.");
  const { chromium, devices } = await import("playwright-core");
  const exe = process.env.CREATIVE_CHROME_PATH;
  const b = await chromium.launch({ executablePath: exe, channel: exe ? undefined : process.env.CREATIVE_CHROME_CHANNEL || "chrome" });
  const out = {};
  try {
    for (const k of kinds) {
      const c = await b.newContext(k === "desktop" ? { viewport: { width: 1280, height: 794 } } : { ...devices["iPhone 13"], defaultBrowserType: undefined });
      const p = await c.newPage(); await p.goto(u.href, { waitUntil: "load", timeout: 45_000 }); await p.waitForTimeout(1500);
      const w = k === "desktop" ? 1280 : 390, h = Math.min(4200, await p.evaluate(() => document.documentElement.scrollHeight));
      const shot = await p.screenshot({ type: "jpeg", quality: 82, fullPage: true, clip: { x: 0, y: 0, width: w, height: h } });
      out[k] = { src: `data:image/jpeg;base64,${shot.toString("base64")}`, width: w }; await c.close();
    }
  } finally { await b.close(); }
  return out;
}

export async function runJob(client, job, { workDir, modelDir }) {
  const dir = path.join(workDir, job.id); // kept between attempts: finished scenes are not filmed twice
  await mkdir(dir, { recursive: true });
  let last = { progress: 1, stage: "starting" }, stopped = false;
  const report = async (progress, stage) => { last = { progress, stage }; const r = await client.progress(job.id, last).catch((e) => { if (e.status === 401) throw e; return {}; }); if (r.stop) { stopped = true; throw new Stopped(); } };
  const beat = setInterval(() => { client.progress(job.id, last).then((r) => { if (r.stop) stopped = true; }).catch(() => undefined); }, 20_000);
  const t = Date.now();
  try {
    if (job.kind === "render") {
      const { id, plan, websiteUrl } = job.payload;
      const kinds = [...new Set(plan.beats.filter((b) => b.beat.startsWith("my_site")).map((b) => (b.beat === "my_site_tour" ? "desktop" : "mobile")))];
      if (kinds.length) await report(2, "recording the website");
      if (kinds.length && !websiteUrl) throw Object.assign(new Error("This video films the workspace's website, but no website is saved in the workspace."), { permanent: true });
      const board = compileBoard(plan, { id: `video-${id}`, shots: kinds.length ? await recordSite(websiteUrl, kinds) : {} });
      const steps = plan.beats.length + 3; let n = 0;
      const rep = await render(board, { outDir: dir, modelDir, log: async (m) => { if (stopped) throw new Stopped(); await report(3 + (90 * n++) / steps, m); } });
      await report(94, "uploading");
      const video = await client.upload(job.id, path.join(dir, rep.file), "video/mp4");
      const image = await client.upload(job.id, path.join(dir, rep.file.replace(/\.mp4$/, ".jpg")), "image/jpeg");
      await client.complete(job.id, { videoMediaId: video, imageMediaId: image, ms: Date.now() - t, report: rep });
    } else {
      const file = path.join(dir, "input.bin");
      await report(5, "fetching the file"); await client.input(job.id, file);
      await report(20, "measuring shots, sound and speech");
      const { report: analysis, sheet } = await analyse(file, path.join(dir, "analysis"));
      await report(90, "uploading");
      const image = sheet ? await client.upload(job.id, sheet, "image/jpeg") : undefined;
      await client.complete(job.id, { imageMediaId: image, ms: Date.now() - t, analysis });
    }
    await rm(dir, { recursive: true, force: true });
    return "done";
  } catch (e) {
    if (e instanceof Stopped || e.code === "creative_not_held") { await rm(dir, { recursive: true, force: true }); return "stopped"; }
    await client.fail(job.id, { message: String(e.message).slice(0, 900), permanent: e.permanent === true }).catch(() => undefined);
    return `failed: ${e.message}`;
  } finally { clearInterval(beat); }
}

async function main() {
  const { IGERALD_URL: url, IGERALD_WORKER_TOKEN: token } = process.env;
  if (!url || !token) { console.error("Set IGERALD_URL and IGERALD_WORKER_TOKEN."); process.exit(2); }
  const once = process.argv.includes("--once"), client = api(url, token);
  const workDir = process.env.CREATIVE_WORK_DIR || path.join(os.homedir(), ".cache/igerald-creative/work"), modelDir = process.env.CREATIVE_MODEL_DIR || path.join(os.homedir(), ".cache/igerald-creative/kokoro");
  await mkdir(workDir, { recursive: true });
  const speaks = await stat(path.join(modelDir, "kokoro-v1.0.onnx")).then(() => true, () => false);
  if (!speaks) console.error(`Voice model not found in ${modelDir}: this computer will only analyse videos. See docs/LOCAL-WORKER.md.`);
  let quit = false, wait = 5; process.on("SIGINT", () => { if (quit) process.exit(1); quit = true; console.error("Finishing the current job, then stopping. Press Ctrl+C again to stop now."); });
  console.error(`iGerald creative worker ${VERSION} → ${new URL(url).host}`);
  while (!quit) {
    try {
      const { job, paused } = await client.claim({ kinds: speaks ? ["render", "analyse"] : ["analyse"], stats: await machineStats(workDir) });
      wait = 5;
      if (job) { console.error(`job ${job.id} (${job.kind})`); console.error(`job ${job.id}: ${await runJob(client, job, { workDir, modelDir })}`); if (!once) continue; }
      if (once) break;
      await new Promise((r) => setTimeout(r, paused ? 30_000 : 15_000));
    } catch (e) {
      if (e.status === 401) { console.error("This computer is no longer authorised. Create a new token in iGerald → Local computer."); process.exit(3); }
      if (once) throw e;
      console.error(`iGerald cannot be reached (${e.message}). Trying again in ${wait} s.`); // offline: jobs wait on the server
      await new Promise((r) => setTimeout(r, wait * 1000)); wait = Math.min(300, wait * 2);
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
