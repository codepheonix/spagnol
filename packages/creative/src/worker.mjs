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
  // On the server the app and this worker share a private container network: the plain address of the app's container ("http://web:3000") is accepted only when the server says so.
  const inside = process.env.IGERALD_PRIVATE_NETWORK === "1" && /^http:\/\/[a-z0-9-]+(:\d+)?$/.test(root);
  if (!inside && !/^https:\/\//.test(root) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(root)) throw new Error("IGERALD_URL must start with https://");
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
    async clip(id, mediaId, file) {
      const r = await fetch(`${root}/api/worker/jobs/${id}/footage/${mediaId}`, { headers, signal: AbortSignal.timeout(300_000) });
      if (!r.ok) throw new Error(`A clip could not be fetched (HTTP ${r.status}).`);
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

const LLM = () => (process.env.IGERALD_LLM_URL || "").replace(/\/$/, "");
/** One answer from the model server on this machine (Ollama, llama.cpp, LM Studio: any OpenAI-compatible one). */
export async function askLocal(q) {
  const base = LLM(); if (!/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/.test(base)) throw Object.assign(new Error("Set IGERALD_LLM_URL to the model server on this machine, for example http://127.0.0.1:11434/v1."), { permanent: true });
  const body = { ...(q.model ? { model: q.model } : {}), messages: [{ role: "system", content: q.system }, { role: "user", content: q.user }], temperature: typeof q.temperature === "number" ? Math.min(1.5, Math.max(0, q.temperature)) : 0.7, max_tokens: q.maxTokens ?? 2000, stream: true, chat_template_kwargs: { enable_thinking: false }, ...(q.schema ? { response_format: { type: "json_schema", json_schema: { name: "plan", strict: true, schema: q.schema } } } : {}) };
  const send = (b) => fetch(`${base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${process.env.IGERALD_LLM_KEY || "local"}` }, body: JSON.stringify(b) });
  let r = await send(body), refused = r.ok ? "" : await r.text();
  // llama-cpp-python's server knows the schema only under its earlier spelling, and says so with a 4xx or a 500.
  if (!r.ok && q.schema && /response_format/.test(refused)) { r = await send({ ...body, response_format: { type: "json_object", schema: q.schema } }); refused = r.ok ? "" : await r.text(); }
  if (!r.ok) throw new Error(`The local model answered ${r.status}: ${refused.slice(0, 300)}`);
  let text = "", model = q.model || "", buf = ""; const dec = new TextDecoder();
  for await (const part of r.body) { buf += dec.decode(part, { stream: true }); const lines = buf.split("\n"); buf = lines.pop(); for (const l of lines) { if (!l.startsWith("data:") || l.includes("[DONE]")) continue; const d = JSON.parse(l.slice(5)); model = d.model || model; text += d.choices?.[0]?.delta?.content ?? ""; } }
  if (!text.trim()) throw new Error("The local model returned no text.");
  return { text, model };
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
      const { id, plan, websiteUrl, footage = {} } = job.payload, files = {};
      for (const [i, f] of Object.entries(footage)) { await report(2, "fetching the clips"); const file = path.join(dir, `clip-${f.mediaId}`); if (!(await stat(file).catch(() => null))) await client.clip(job.id, f.mediaId, file); files[i] = { file, start: f.start, generated: f.generated === true, wide: f.wide === true }; }
      const board = compileBoard(plan, { id: `video-${id}`, footage: files, websiteUrl, brandName: job.payload.brandName });
      const steps = plan.beats.length + 3; let n = 0;
      const rep = await render(board, { outDir: dir, modelDir, log: async (m) => { if (stopped) throw new Stopped(); await report(3 + (90 * n++) / steps, m); } });
      await report(94, "uploading");
      const video = await client.upload(job.id, path.join(dir, rep.file), "video/mp4");
      const image = await client.upload(job.id, path.join(dir, rep.file.replace(/\.mp4$/, ".jpg")), "image/jpeg");
      await client.complete(job.id, { videoMediaId: video, imageMediaId: image, ms: Date.now() - t, report: rep });
    } else if (job.kind === "design") {
      await report(10, "drawing the pages");
      const { renderDesign } = await import("./design.mjs");
      const r = await renderDesign(job.payload, path.join(dir, "design"));
      const bad = r.fits.indexOf(false);
      if (bad >= 0) throw Object.assign(new Error(`The text does not fit on page ${bad + 1}. Shorten it.`), { permanent: true });
      await report(70, "uploading");
      const mediaIds = [];
      for (const f of r.images) mediaIds.push(await client.upload(job.id, f, "image/png"));
      if (r.pdf) mediaIds.push(await client.upload(job.id, r.pdf, "application/pdf"));
      await client.complete(job.id, { mediaIds, ms: Date.now() - t });
    } else if (job.kind === "write") {
      await report(5, "writing with the local model");
      // "fetch failed" tells an owner nothing: say which program did not answer.
      const { text, model } = await askLocal(job.payload).catch((e) => { throw /fetch failed|ECONNREFUSED/i.test(String(e?.message)) ? new Error("The text model on this machine did not answer. Start LM Studio, Ollama or your model server, then try again.") : e; });
      await client.complete(job.id, { text, model, ms: Date.now() - t });
    } else if (job.kind === "measure") {
      const file = path.join(dir, "video.mp4");
      await report(5, "fetching the video"); await client.input(job.id, file);
      await report(30, "looking at the video as on a phone");
      const { lookAtVideo } = await import("./pipeline.mjs");
      await client.complete(job.id, { ms: Date.now() - t, report: { look: await lookAtVideo(file) } });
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
  if (!speaks) console.error(`Voice model not found in ${modelDir}: this worker will only analyse videos. See docs/LOCAL-WORKER.md.`);
  let quit = false, wait = 5, toldDown = false; process.on("SIGINT", () => { if (quit) process.exit(1); quit = true; console.error("Finishing the current job, then stopping. Press Ctrl+C again to stop now."); });
  console.error(`iGerald creative worker ${VERSION} → ${new URL(url).host}`);
  process.on("SIGTERM", () => { quit = true; console.error("Stopping after the current job."); });
  const alive = setInterval(() => void writeFile(path.join(workDir, "alive"), String(Date.now())).catch(() => undefined), 20_000); alive.unref();   // read by the container's health check
  while (!quit) {
    try {
      // IGERALD_WORKER_KINDS narrows what this worker takes (for example "write" on a machine whose memory is full with the text model).
      // Writing is offered only while the model server answers: a week waits for the model instead of failing three times in a second.
      const writes = LLM() ? await fetch(`${LLM()}/models`, { signal: AbortSignal.timeout(4000) }).then((r) => r.ok, () => false) : false;
      if (LLM() && !writes && !toldDown) { console.error("The text model on this machine is not answering. Writing jobs wait until it does."); toldDown = true; } else if (writes && toldDown) { console.error("The text model answers again."); toldDown = false; }
      const only = (process.env.IGERALD_WORKER_KINDS ?? "").split(",").map((k) => k.trim()).filter(Boolean), able = ["analyse", "design", "measure", ...(speaks ? ["render"] : []), ...(writes ? ["write"] : [])];
      // IGERALD_WORKER_MODEL names the text model(s) this machine has loaded (comma-separated, as written in the app). Unset: any writing job is taken.
      const models = (process.env.IGERALD_WORKER_MODEL ?? "").split(",").map((k) => k.trim()).filter(Boolean);
      const { job, paused } = await client.claim({ kinds: only.length ? able.filter((k) => only.includes(k)) : able, ...(models.length ? { models } : {}), stats: await machineStats(workDir) });
      wait = 5;
      if (job) { console.error(`job ${job.id} (${job.kind})`); console.error(`job ${job.id}: ${await runJob(client, job, { workDir, modelDir })}`); if (!once) continue; }
      if (once) break;
      await new Promise((r) => setTimeout(r, paused ? 30_000 : 15_000));
    } catch (e) {
      if (e.status === 401) { console.error("This worker is no longer authorised. Create a new token in iGerald → Workers."); process.exit(3); }
      if (once) throw e;
      console.error(`iGerald cannot be reached (${e.message}). Trying again in ${wait} s.`); // offline: jobs wait on the server
      await new Promise((r) => setTimeout(r, wait * 1000)); wait = Math.min(300, wait * 2);
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
