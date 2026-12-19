/**
 * Video for content ideas, through OpenRouter's video generation API.
 *
 *   1. The owner saves an OpenRouter key for video (separate from the AI-drafts key).
 *   2. For an idea, iGerald plans one clip per scene (9:16), priced from OpenRouter's live per-second
 *      rate. Nothing is spent until the owner confirms that price; the server recomputes it and
 *      refuses if it changed.
 *   3. Queue jobs submit the clips, poll them (about every 30 s), keep each finished clip in the
 *      Media library with its real cost, then join them into one video attached to the idea.
 *
 * Truthfulness: a clip whose submission may have reached OpenRouter but whose job id was not saved
 * is never re-sent (that could charge twice); it is marked for the owner's review instead.
 */
import { z } from "zod";
import { prisma, type VideoRender, type Prisma } from "@sm/db";
import { http } from "@sm/integrations";
import { getSecretSetting, setSecretSetting } from "./settings";
import { AppError } from "./connections";
import { enqueue, PermanentJobError, RetryableJobError } from "./queue";
import { audit, notify } from "./audit";
import { createMediaFromBytes } from "./media";

export const OPENROUTER_ORIGIN = "https://openrouter.ai";
const KEY_SETTING = "video.openrouterKey";
const POLL_EVERY_MS = 30_000;
const MAX_POLLS = 80; // about 40 minutes
export const MAX_SCENES = 8;

// ---------------------------------------------------------------------------------------------
// Key
// ---------------------------------------------------------------------------------------------

export async function getVideoKey(): Promise<string | null> {
  return (await getSecretSetting(KEY_SETTING)) ?? process.env.OPENROUTER_VIDEO_KEY ?? null;
}

function auth(key: string) {
  return { authorization: `Bearer ${key}`, "x-title": "iGerald", "http-referer": process.env.PUBLIC_APP_URL ?? "https://igerald.it" };
}

function orError(status: number, data: unknown, fallback: string): AppError {
  const msg = (data as { error?: { message?: string } })?.error?.message;
  if (status === 401 || status === 403) return new AppError("OpenRouter refused the key. Check it in Settings → Video.", 401, "video_key_refused");
  if (status === 402) return new AppError(msg ? `OpenRouter: ${msg}` : "OpenRouter needs more credit for this video.", 402, "video_credit");
  return new AppError(msg ? `OpenRouter: ${msg}` : fallback, status >= 500 ? 502 : 400, "video_provider_error");
}

/** Checks the key with OpenRouter (free call) before it replaces the saved one; "" removes it. */
export async function saveVideoKey(userId: string, key: string): Promise<{ label: string | null; limitRemaining: number | null }> {
  if (!key) {
    await setSecretSetting(KEY_SETTING, null);
    await audit({ actorUserId: userId, action: "video.key_removed" });
    return { label: null, limitRemaining: null };
  }
  const r = await http<{ data?: { label?: string; limit_remaining?: number | null } }>(`${OPENROUTER_ORIGIN}/api/v1/key`, { headers: auth(key), timeoutMs: 15_000 });
  if (r.status !== 200) throw orError(r.status, r.data, "OpenRouter did not accept the key.");
  await setSecretSetting(KEY_SETTING, key);
  await audit({ actorUserId: userId, action: "video.key_saved" });
  return { label: r.data?.data?.label ?? null, limitRemaining: r.data?.data?.limit_remaining ?? null };
}

// ---------------------------------------------------------------------------------------------
// Models and prices
// ---------------------------------------------------------------------------------------------

export interface VideoModel {
  id: string;
  name: string;
  description: string;
  durations: number[];
  resolutions: string[];
  aspectRatios: string[];
  audio: boolean;
  /** USD per second of output; null when OpenRouter lists no price for that mode. */
  pricePerSecond: { withAudio: number | null; withoutAudio: number | null };
}

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function parseVideoModels(data: unknown): VideoModel[] {
  const list = (data as { data?: unknown[] })?.data ?? [];
  const out: VideoModel[] = [];
  for (const m of list as Array<Record<string, unknown>>) {
    if (!m || typeof m.id !== "string") continue;
    const tasks = m.supported_tasks as string[] | null | undefined;
    if (Array.isArray(tasks) && tasks.length && !tasks.includes("generate")) continue; // upscalers and editors
    const skus = (m.pricing_skus ?? {}) as Record<string, unknown>;
    const withAudio = num(skus.duration_seconds_with_audio);
    const withoutAudio = num(skus.duration_seconds_without_audio) ?? num(skus.duration_seconds);
    const durations = (Array.isArray(m.supported_durations) ? m.supported_durations : []).map(Number).filter((d) => Number.isFinite(d) && d > 0).sort((a, b) => a - b);
    out.push({
      id: m.id,
      name: typeof m.name === "string" ? m.name : m.id,
      description: typeof m.description === "string" ? m.description.slice(0, 300) : "",
      durations,
      resolutions: Array.isArray(m.supported_resolutions) ? (m.supported_resolutions as string[]) : [],
      aspectRatios: Array.isArray(m.supported_aspect_ratios) ? (m.supported_aspect_ratios as string[]) : [],
      audio: m.generate_audio === true,
      pricePerSecond: { withAudio, withoutAudio },
    });
  }
  return out;
}

let modelCache: { at: number; models: VideoModel[] } | null = null;
export function resetVideoModelCache() {
  modelCache = null;
}

/** OpenRouter's current video models with their prices (cached for ten minutes). */
export async function listVideoModels(): Promise<VideoModel[]> {
  const key = await getVideoKey();
  if (!key) throw new AppError("Add an OpenRouter key in Settings → Video first.", 412, "video_key_missing");
  if (modelCache && Date.now() - modelCache.at < 10 * 60_000) return modelCache.models;
  const r = await http(`${OPENROUTER_ORIGIN}/api/v1/videos/models`, { headers: auth(key), timeoutMs: 20_000 });
  if (r.status !== 200) throw orError(r.status, r.data, "OpenRouter did not list its video models.");
  const models = parseVideoModels(r.data);
  modelCache = { at: Date.now(), models };
  return models;
}

// ---------------------------------------------------------------------------------------------
// Plan and price
// ---------------------------------------------------------------------------------------------

export interface PlannedClip { index: number; seconds: number; prompt: string }
export interface VideoPlan { model: string; resolution: string; aspectRatio: string; audio: boolean; clips: PlannedClip[]; totalSeconds: number; pricePerSecond: number; estimateUsd: number }

interface SceneLike { seconds?: number; visual?: string; onScreenText?: string; voiceover?: string }

/** The supported duration closest to what the scene asks for (ties go to the shorter, cheaper one). */
export function pickDuration(wanted: number, supported: number[]): number {
  if (!supported.length) return Math.max(1, Math.round(wanted || 5));
  return supported.reduce((best, d) => (Math.abs(d - wanted) < Math.abs(best - wanted) ? d : best), supported[0]!);
}

function clipPrompt(idea: { title: string; hook: string }, scene: SceneLike, i: number, total: number, audio: boolean): string {
  return [
    `Vertical 9:16 animated motion-graphics short, scene ${i + 1} of ${total}, for a video titled "${idea.title}".`,
    scene.visual ? `Visual: ${scene.visual}` : "",
    scene.onScreenText ? `Clean, legible on-screen text: "${scene.onScreenText}".` : "",
    audio && scene.voiceover ? `Narration (clear, natural voice): "${scene.voiceover}".` : "",
    "Modern, polished, smooth camera motion, consistent style across scenes. No watermarks, no logos of other brands, no real people's likeness.",
  ].filter(Boolean).join(" ").slice(0, 1800);
}

export function planVideo(idea: { title: string; hook: string; script: string; scenes: unknown }, model: VideoModel, opts: { audio: boolean; resolution?: string }): VideoPlan {
  const audio = opts.audio && model.audio;
  const price = audio ? (model.pricePerSecond.withAudio ?? model.pricePerSecond.withoutAudio) : (model.pricePerSecond.withoutAudio ?? model.pricePerSecond.withAudio);
  if (price === null) throw new AppError(`OpenRouter lists no price for ${model.name}${audio ? " with sound" : ""}, so iGerald will not start it.`, 422, "video_no_price");
  if (model.aspectRatios.length && !model.aspectRatios.includes("9:16")) throw new AppError(`${model.name} cannot make vertical (9:16) video.`, 422, "video_no_vertical");
  const resolution = opts.resolution && (!model.resolutions.length || model.resolutions.includes(opts.resolution)) ? opts.resolution : model.resolutions.includes("720p") ? "720p" : (model.resolutions[0] ?? "720p");
  let scenes = (Array.isArray(idea.scenes) ? idea.scenes : []) as SceneLike[];
  if (!scenes.length) scenes = [{ seconds: 8, visual: idea.hook || idea.title, voiceover: idea.script.slice(0, 400) }];
  scenes = scenes.slice(0, MAX_SCENES);
  const clips = scenes.map((s, i) => ({ index: i, seconds: pickDuration(Number(s.seconds) || 5, model.durations), prompt: clipPrompt(idea, s, i, scenes.length, audio) }));
  const totalSeconds = clips.reduce((t, c) => t + c.seconds, 0);
  // 4K has its own SKU; this build only plans up to 1080p, where the unsuffixed price applies.
  return { model: model.id, resolution, aspectRatio: "9:16", audio, clips, totalSeconds, pricePerSecond: price, estimateUsd: Math.round(totalSeconds * price * 100) / 100 };
}

async function ownedIdea(userId: string, ideaId: string) {
  const idea = await prisma.contentIdea.findFirst({ where: { id: ideaId, brand: { ownerId: userId, archivedAt: null } } });
  if (!idea) throw new AppError("Idea not found.", 404, "not_found");
  return idea;
}

export const videoOptionsSchema = z.object({ model: z.string().min(1).max(200), audio: z.boolean().default(true), resolution: z.string().max(10).optional() });

export async function estimateVideo(userId: string, ideaId: string, input: z.infer<typeof videoOptionsSchema>): Promise<VideoPlan> {
  const idea = await ownedIdea(userId, ideaId);
  const model = (await listVideoModels()).find((m) => m.id === input.model);
  if (!model) throw new AppError("That video model is not offered by OpenRouter right now.", 404, "video_model_unknown");
  return planVideo(idea, model, input);
}

// ---------------------------------------------------------------------------------------------
// Start (the only place that leads to spending)
// ---------------------------------------------------------------------------------------------

export type ClipState = PlannedClip & { status: "planned" | "submitting" | "pending" | "completed" | "failed" | "uncertain"; jobId?: string; pollingUrl?: string; contentUrl?: string; mediaId?: string; costUsd?: number | null; error?: string };

export async function startVideo(userId: string, ideaId: string, input: z.infer<typeof videoOptionsSchema> & { confirmedUsd: number }): Promise<VideoRender> {
  const idea = await ownedIdea(userId, ideaId);
  const running = await prisma.videoRender.findFirst({ where: { ideaId, status: { in: ["queued", "generating", "joining"] } } });
  if (running) throw new AppError("A video for this idea is already being made.", 409, "video_running");
  const plan = await estimateVideo(userId, ideaId, input);
  // The price the owner saw must be the price that will be charged (within a cent).
  if (Math.abs(plan.estimateUsd - input.confirmedUsd) > 0.01) throw new AppError(`The price changed to $${plan.estimateUsd.toFixed(2)}. Check it and confirm again.`, 409, "video_price_changed");
  const clips: ClipState[] = plan.clips.map((c) => ({ ...c, status: "planned" }));
  const render = await prisma.videoRender.create({
    data: { brandId: idea.brandId, ideaId, createdById: userId, model: plan.model, resolution: plan.resolution, aspectRatio: plan.aspectRatio, audio: plan.audio, status: "queued", clips: clips as unknown as Prisma.InputJsonValue, estimateUsd: plan.estimateUsd },
  });
  await audit({ actorUserId: userId, brandId: idea.brandId, action: "video.started", details: { renderId: render.id, model: plan.model, seconds: plan.totalSeconds, estimateUsd: plan.estimateUsd } });
  await enqueue("video_submit", { renderId: render.id }, { dedupeKey: `video_submit:${render.id}`, brandId: idea.brandId, maxAttempts: 3 });
  return render;
}

export async function getVideoRender(userId: string, renderId: string): Promise<VideoRender> {
  const r = await prisma.videoRender.findFirst({ where: { id: renderId, brand: { ownerId: userId } } });
  if (!r) throw new AppError("Not found.", 404, "not_found");
  return r;
}

export async function latestRenders(userId: string, ideaIds: string[]): Promise<VideoRender[]> {
  if (!ideaIds.length) return [];
  return prisma.videoRender.findMany({ where: { ideaId: { in: ideaIds }, brand: { ownerId: userId } }, orderBy: { createdAt: "desc" } });
}

// ---------------------------------------------------------------------------------------------
// Queue jobs
// ---------------------------------------------------------------------------------------------

const MAX_CLIP_BYTES = 200 * 1024 * 1024;

/** The key goes only to OpenRouter: a redirect to storage elsewhere is followed without it. */
export async function downloadClip(url: string, key: string): Promise<Buffer> {
  let res = await fetch(url, { headers: auth(key), redirect: "manual", signal: AbortSignal.timeout(120_000) });
  if (res.status >= 300 && res.status < 400) {
    const next = res.headers.get("location");
    if (!next) throw new Error("The clip download was redirected without an address.");
    const target = new URL(next, url);
    if (target.protocol !== "https:") throw new Error("The clip download was redirected to an insecure address.");
    res = await fetch(target, { redirect: "follow", signal: AbortSignal.timeout(120_000) });
  }
  if (!res.ok) throw new Error(`The clip could not be downloaded (HTTP ${res.status}).`);
  const size = Number(res.headers.get("content-length") ?? 0);
  if (size > MAX_CLIP_BYTES) throw new Error("The clip is larger than 200 MB.");
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > MAX_CLIP_BYTES) throw new Error("The clip is larger than 200 MB.");
  return bytes;
}

const clipsOf = (r: VideoRender) => r.clips as unknown as ClipState[];
async function saveClips(id: string, clips: ClipState[], data: Prisma.VideoRenderUpdateInput = {}) {
  await prisma.videoRender.update({ where: { id }, data: { clips: clips as unknown as Prisma.InputJsonValue, ...data } });
}

async function failRender(r: VideoRender, message: string) {
  const clips = clipsOf(r);
  const cost = clips.reduce((t, c) => t + (c.costUsd ?? 0), 0);
  await prisma.videoRender.update({ where: { id: r.id }, data: { status: "failed", error: message.slice(0, 500), costUsd: cost || null, finishedAt: new Date() } });
  await notify({ brandId: r.brandId, level: "warning", title: "Video could not be made", body: message, link: "/brain" });
}

/** Sends every planned clip to OpenRouter once. */
export async function videoSubmitJob(renderId: string) {
  const r = await prisma.videoRender.findUnique({ where: { id: renderId } });
  if (!r || r.status === "done" || r.status === "failed") return { skipped: true };
  const key = await getVideoKey();
  if (!key) {
    await failRender(r, "The OpenRouter video key was removed.");
    throw new PermanentJobError("No video key.");
  }
  const clips = clipsOf(r);
  await prisma.videoRender.update({ where: { id: r.id }, data: { status: "generating", startedAt: r.startedAt ?? new Date() } });
  for (const c of clips) {
    if (c.status === "submitting") {
      // A previous attempt stopped between sending and saving: it may already be charged.
      c.status = "uncertain";
      c.error = "Sending was interrupted; it may have reached OpenRouter. Not sent again. Check your OpenRouter activity.";
      await saveClips(r.id, clips);
      continue;
    }
    if (c.status !== "planned") continue;
    c.status = "submitting";
    await saveClips(r.id, clips);
    type SubmitReply = { id?: string; polling_url?: string; status?: string; error?: { message?: string } };
    const res: { status: number; data: SubmitReply | null } = await http<SubmitReply>(`${OPENROUTER_ORIGIN}/api/v1/videos`, {
      method: "POST",
      headers: auth(key),
      timeoutMs: 60_000,
      json: { model: r.model, prompt: c.prompt, duration: c.seconds, resolution: r.resolution, aspect_ratio: r.aspectRatio, ...(r.audio ? { generate_audio: true } : {}), user: r.brandId },
    }).catch((err: Error) => ({ status: 0, data: { error: { message: err.message } } }));
    if (res.status === 200 || res.status === 201 || res.status === 202) {
      if (!res.data?.id) {
        c.status = "uncertain";
        c.error = "OpenRouter accepted the clip but returned no job id.";
      } else {
        c.status = "pending";
        c.jobId = res.data.id;
        c.pollingUrl = res.data.polling_url && res.data.polling_url.startsWith(`${OPENROUTER_ORIGIN}/`) ? res.data.polling_url : `${OPENROUTER_ORIGIN}/api/v1/videos/${encodeURIComponent(res.data.id)}`;
      }
    } else if (res.status === 0) {
      c.status = "uncertain";
      c.error = `No answer from OpenRouter (${res.data?.error?.message ?? "network"}); not sent again.`;
    } else {
      c.status = "failed";
      c.error = orError(res.status, res.data, `OpenRouter refused the clip (HTTP ${res.status}).`).message;
    }
    await saveClips(r.id, clips);
    if (res.status === 402 || res.status === 401) break; // no credit or bad key: stop sending the rest
  }
  for (const c of clips) if (c.status === "planned") { c.status = "failed"; c.error = c.error ?? "Not sent: an earlier clip was refused."; }
  await saveClips(r.id, clips);
  if (!clips.some((c) => c.status === "pending")) {
    await failRender(r, clips.find((c) => c.error)?.error ?? "No clip could be started.");
    return { started: 0 };
  }
  await enqueue("video_poll", { renderId: r.id, round: 1 }, { dedupeKey: `video_poll:${r.id}:1`, brandId: r.brandId, runAt: new Date(Date.now() + POLL_EVERY_MS), maxAttempts: 3 });
  return { started: clips.filter((c) => c.status === "pending").length };
}

/** Checks pending clips; keeps finished ones in the Media library; when all are settled, joins them. */
export async function videoPollJob(renderId: string, round: number) {
  const r = await prisma.videoRender.findUnique({ where: { id: renderId } });
  if (!r || r.status !== "generating") return { skipped: true };
  const key = await getVideoKey();
  if (!key) {
    await failRender(r, "The OpenRouter video key was removed.");
    throw new PermanentJobError("No video key.");
  }
  const clips = clipsOf(r);
  for (const c of clips) {
    if (c.status !== "pending" || !c.pollingUrl) continue;
    const res = await http<{ status?: string; unsigned_urls?: string[]; usage?: { cost?: number }; error?: unknown }>(c.pollingUrl, { headers: auth(key), timeoutMs: 20_000 });
    if (res.status === 429 || res.status >= 500) throw new RetryableJobError(`OpenRouter is busy (HTTP ${res.status}).`);
    if (res.status !== 200) { c.status = "failed"; c.error = orError(res.status, res.data, "The clip could not be checked.").message; continue; }
    const st = res.data?.status;
    if (st === "completed") {
      c.costUsd = typeof res.data?.usage?.cost === "number" ? res.data.usage.cost : null;
      const url = res.data?.unsigned_urls?.[0];
      if (!url || !url.startsWith(`${OPENROUTER_ORIGIN}/`)) { c.status = "failed"; c.error = "OpenRouter returned no download link for the clip."; continue; }
      c.contentUrl = url;
      const bytes = await downloadClip(url, key).catch((e: Error) => e);
      if (bytes instanceof Error) { c.status = "failed"; c.error = bytes.message; continue; }
      const media = await createMediaFromBytes({ brandId: r.brandId, filename: `clip-${r.id}-${c.index + 1}.mp4`, mimeType: "video/mp4", bytes, altText: `Scene ${c.index + 1}` });
      if (media.status !== "ready") { c.status = "failed"; c.error = media.error ?? "The clip could not be stored."; continue; }
      c.mediaId = media.id;
      c.status = "completed";
    } else if (st === "failed" || st === "cancelled" || st === "expired") {
      c.status = "failed";
      const e = res.data?.error;
      c.error = `OpenRouter: ${typeof e === "string" ? e : ((e as { message?: string })?.message ?? st)}`;
    }
  }
  const cost = clips.reduce((t, c) => t + (c.costUsd ?? 0), 0);
  await saveClips(r.id, clips, { costUsd: cost || null });
  if (clips.some((c) => c.status === "pending")) {
    if (round >= MAX_POLLS) {
      for (const c of clips) if (c.status === "pending") { c.status = "failed"; c.error = "Still not finished after 40 minutes."; }
      await saveClips(r.id, clips);
    } else {
      await enqueue("video_poll", { renderId: r.id, round: round + 1 }, { dedupeKey: `video_poll:${r.id}:${round + 1}`, brandId: r.brandId, runAt: new Date(Date.now() + POLL_EVERY_MS), maxAttempts: 3 });
      return { pending: clips.filter((c) => c.status === "pending").length };
    }
  }
  const done = clips.filter((c) => c.status === "completed");
  if (!done.length) {
    await failRender(r, clips.find((c) => c.error)?.error ?? "No clip finished.");
    return { done: 0 };
  }
  await prisma.videoRender.update({ where: { id: r.id }, data: { status: "joining" } });
  await enqueue("video_join", { renderId: r.id }, { dedupeKey: `video_join:${r.id}`, brandId: r.brandId, maxAttempts: 2 });
  return { done: done.length };
}

/** Joins the finished clips (in scene order) and attaches the result to the idea. */
export async function videoJoinJob(renderId: string) {
  const r = await prisma.videoRender.findUnique({ where: { id: renderId } });
  if (!r || r.status !== "joining") return { skipped: true };
  const clips = clipsOf(r).filter((c) => c.status === "completed" && c.mediaId).sort((a, b) => a.index - b.index);
  const { getStorage } = await import("@sm/media");
  const assets = await prisma.mediaAsset.findMany({ where: { id: { in: clips.map((c) => c.mediaId!) }, brandId: r.brandId } });
  const inputs = await Promise.all(clips.map(async (c) => getStorage().get(assets.find((a) => a.id === c.mediaId)!.storageKey)));
  let mediaId: string;
  if (inputs.length === 1) {
    mediaId = clips[0]!.mediaId!;
  } else {
    const { joinClips } = await import("./video-join");
    let joined: Buffer;
    try {
      joined = await joinClips(inputs, { width: 720, height: 1280 });
    } catch (err) {
      await failRender(r, `The clips were made (they are in your Media library) but could not be joined: ${(err as Error).message}`);
      throw new PermanentJobError((err as Error).message);
    }
    const idea = r.ideaId ? await prisma.contentIdea.findUnique({ where: { id: r.ideaId } }) : null;
    const media = await createMediaFromBytes({ brandId: r.brandId, filename: `video-${(idea?.title ?? r.id).replace(/[^\w-]+/g, "-").slice(0, 60)}.mp4`, mimeType: "video/mp4", bytes: joined, altText: idea?.title ?? null });
    if (media.status !== "ready") {
      await failRender(r, media.error ?? "The joined video could not be stored.");
      throw new PermanentJobError("store failed");
    }
    mediaId = media.id;
  }
  const failed = clipsOf(r).filter((c) => c.status !== "completed").length;
  await prisma.videoRender.update({ where: { id: r.id }, data: { status: "done", mediaId, finishedAt: new Date(), error: failed ? `${failed} scene(s) could not be made and were left out.` : null } });
  let attached = 0;
  if (r.ideaId) {
    await prisma.contentIdea.update({ where: { id: r.ideaId }, data: { mediaId } });
    // Posts already made from this idea that have not gone out and carry no media get the video.
    const posts = await prisma.post.findMany({ where: { brandId: r.brandId, campaignTag: `idea:${r.ideaId}`, status: { in: ["draft", "validated", "scheduled"] }, media: { none: {} } }, select: { id: true } });
    for (const p of posts) await prisma.postMedia.create({ data: { postId: p.id, mediaId, position: 0 } });
    attached = posts.length;
  }
  await notify({ brandId: r.brandId, title: "Your video is ready", body: `Watch it before it is posted.${attached ? ` It was added to ${attached} scheduled post(s) of this idea.` : ""}${failed ? ` ${failed} scene(s) were left out.` : ""}`, link: "/brain" });
  return { mediaId };
}
