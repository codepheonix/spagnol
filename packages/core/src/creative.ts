/**
 * Local creative workers and their jobs. Filming and analysing video needs a real computer, so the
 * hosted app only keeps a queue: the owner's worker signs in with its own token, claims a job over
 * HTTPS, reports progress and uploads the result. With no worker online jobs simply wait; nothing
 * else in the app depends on one.
 */
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma, type CreativeJob, type CreativeWorker, type Prisma } from "@sm/db";
import { getStorage } from "@sm/media";
import { AppError } from "./connections";
import { audit, notify } from "./audit";
import { finalizeMediaUpload, presignMediaUpload } from "./media";

const sha = (x: string) => createHash("sha256").update(x).digest("hex");
export const ONLINE_MS = 90_000;
const LOST_MS = 3 * 60_000;
const J = (v: unknown) => v as Prisma.InputJsonValue;

// ---------------------------------------------------------------------------------------------
// Workers (owner side)
// ---------------------------------------------------------------------------------------------

export async function createWorker(userId: string, name: string): Promise<{ id: string; token: string }> {
  const token = `igw_${randomBytes(32).toString("base64url")}`;
  const w = await prisma.creativeWorker.create({ data: { ownerId: userId, name: name.trim().slice(0, 60) || "My computer", tokenHash: sha(token) } });
  await audit({ actorUserId: userId, action: "creative.worker_created", targetType: "creative_worker", targetId: w.id });
  return { id: w.id, token }; // shown once; only the hash is stored
}

export const isOnline = (w: { lastSeenAt: Date | null }) => Boolean(w.lastSeenAt && Date.now() - w.lastSeenAt.getTime() < ONLINE_MS);

export async function listWorkers(userId: string) {
  const ws = await prisma.creativeWorker.findMany({ where: { ownerId: userId, revokedAt: null }, orderBy: { createdAt: "asc" } });
  return ws.map((w) => ({ id: w.id, name: w.name, paused: w.paused, online: isOnline(w), lastSeenAt: w.lastSeenAt, stats: w.stats }));
}

export async function updateWorker(userId: string, id: string, action: "pause" | "resume" | "revoke") {
  const r = await prisma.creativeWorker.updateMany({ where: { id, ownerId: userId, revokedAt: null }, data: action === "revoke" ? { revokedAt: new Date() } : { paused: action === "pause" } });
  if (!r.count) throw new AppError("Computer not found.", 404, "not_found");
  if (action === "revoke") await prisma.creativeJob.updateMany({ where: { workerId: id, status: "running" }, data: { status: "queued", workerId: null, heartbeatAt: null, stage: null, progress: 0 } });
  await audit({ actorUserId: userId, action: `creative.worker_${action}`, targetType: "creative_worker", targetId: id });
}

// ---------------------------------------------------------------------------------------------
// Jobs (owner side)
// ---------------------------------------------------------------------------------------------

export async function enqueueCreative(input: { ownerId: string; brandId: string; kind: "render" | "analyse" | "write" | "design" | "measure"; payload: unknown; variantId?: string; referenceId?: string; projectId?: string; campaignId?: string; itemId?: string }): Promise<CreativeJob> {
  return prisma.creativeJob.create({ data: { ownerId: input.ownerId, brandId: input.brandId, kind: input.kind, payload: J(input.payload), variantId: input.variantId, referenceId: input.referenceId, projectId: input.projectId, campaignId: input.campaignId, itemId: input.itemId } });
}

export async function listCreativeJobs(userId: string, brandId?: string) {
  return prisma.creativeJob.findMany({ where: { ownerId: userId, ...(brandId ? { brandId } : {}) }, orderBy: { createdAt: "desc" }, take: 40, select: { id: true, kind: true, status: true, progress: true, stage: true, attempts: true, error: true, createdAt: true, startedAt: true, finishedAt: true, variantId: true, referenceId: true } });
}

/** Cancel stops a waiting job now and a running one at its next report. Retry starts it from zero. */
export async function actOnCreativeJob(userId: string, id: string, action: "cancel" | "retry") {
  const j = await prisma.creativeJob.findFirst({ where: { id, ownerId: userId } });
  if (!j) throw new AppError("Job not found.", 404, "not_found");
  if (action === "cancel") {
    const r = await prisma.creativeJob.updateMany({ where: { id, status: { in: ["queued", "running"] } }, data: { status: "cancelled", finishedAt: new Date(), stage: null } });
    if (!r.count) throw new AppError("This job has already finished.", 409, "creative_done");
    await reflect(j, "cancelled", "Cancelled.");
  } else {
    const r = await prisma.creativeJob.updateMany({ where: { id, status: { in: ["failed", "cancelled"] } }, data: { status: "queued", attempts: 0, error: null, progress: 0, stage: null, workerId: null, heartbeatAt: null, finishedAt: null } });
    if (!r.count) throw new AppError("Only a failed or cancelled job can be retried.", 409, "creative_busy");
    if (j.variantId) {
      const v = await prisma.videoVariant.update({ where: { id: j.variantId }, data: { status: "queued", error: null } });
      await prisma.videoProject.update({ where: { id: v.projectId }, data: { status: "rendering", error: null, finishedAt: null } });
    }
    if (j.referenceId) await prisma.videoReference.update({ where: { id: j.referenceId }, data: { status: "queued", error: null } });
    if (j.projectId) await prisma.videoProject.updateMany({ where: { id: j.projectId, status: "failed" }, data: { status: "planning", error: null, finishedAt: null } });
  }
}

/** Carries a job's end over to the video or reference it was for. */
async function reflect(j: CreativeJob, state: "failed" | "cancelled", message: string) {
  if (j.variantId) {
    await prisma.videoVariant.updateMany({ where: { id: j.variantId }, data: { status: state, error: message.slice(0, 500), finishedAt: new Date() } });
    const { settleProject } = await import("./studio");
    const v = await prisma.videoVariant.findUnique({ where: { id: j.variantId }, select: { projectId: true } });
    if (v) await settleProject(v.projectId);
  }
  if (j.projectId) { const { failLocalAnswer } = await import("./studio"); await failLocalAnswer(j.projectId, message); }
  if (j.itemId) { const { designFailed } = await import("./campaign"); await designFailed(j.itemId, message); }
  else if (j.campaignId) { const { failCampaign } = await import("./campaign"); await failCampaign(j.campaignId, message); }
  if (j.referenceId) await prisma.videoReference.updateMany({ where: { id: j.referenceId }, data: { status: state === "cancelled" ? "saved" : "failed", error: message.slice(0, 500) } });
}

// ---------------------------------------------------------------------------------------------
// Worker side (called with the worker's own token)
// ---------------------------------------------------------------------------------------------

export async function authenticateWorker(header: string | null): Promise<CreativeWorker> {
  const token = header?.startsWith("Bearer igw_") ? header.slice(7) : null;
  const w = token ? await prisma.creativeWorker.findUnique({ where: { tokenHash: sha(token) } }) : null;
  if (!w || w.revokedAt) throw new AppError("This worker is not authorised.", 401, "worker_unauthorised");
  return w;
}

export const claimSchema = z.object({
  /** What this worker can do right now. Empty is allowed: the worker is alive but can take nothing (its text model is not running, say). */
  kinds: z.array(z.enum(["render", "analyse", "write", "design", "measure"])).max(5),
  /** The names of the text models this worker answers to. When given, it is handed only writing jobs for one of them, so a second model can check what the first one wrote. */
  models: z.array(z.string().trim().min(1).max(160)).max(12).optional(),
  stats: z.object({ cpu: z.number(), memUsedGb: z.number(), memTotalGb: z.number(), diskFreeGb: z.number().nullable(), platform: z.string().max(80), gpu: z.string().max(120).nullable(), version: z.string().max(20) }).partial().optional(),
});

/** Jobs whose worker went silent go back to the queue, or fail once their attempts are used up. */
export async function reapLostCreativeJobs(): Promise<number> {
  const lost = await prisma.creativeJob.findMany({ where: { status: "running", heartbeatAt: { lt: new Date(Date.now() - LOST_MS) } } });
  for (const j of lost) {
    const dead = j.attempts >= j.maxAttempts;
    const r = await prisma.creativeJob.updateMany({ where: { id: j.id, status: "running", heartbeatAt: j.heartbeatAt }, data: dead ? { status: "failed", error: "The computer stopped answering several times.", finishedAt: new Date() } : { status: "queued", workerId: null, heartbeatAt: null, stage: null, progress: 0 } });
    if (r.count && dead) await reflect(j, "failed", "The computer stopped answering several times.");
  }
  return lost.length;
}

export async function claimCreativeJob(w: CreativeWorker, input: z.infer<typeof claimSchema>): Promise<{ paused: boolean; job: null | { id: string; kind: string; payload: unknown } }> {
  await prisma.creativeWorker.update({ where: { id: w.id }, data: { lastSeenAt: new Date(), ...(input.stats ? { stats: J(input.stats) } : {}) } });
  await reapLostCreativeJobs();
  if (w.paused) return { paused: true, job: null };
  if (!input.kinds.length) return { paused: false, job: null };
  const rows = await prisma.$queryRaw<CreativeJob[]>`
    UPDATE "CreativeJob" SET status = 'running', "workerId" = ${w.id}, attempts = attempts + 1, progress = 0, stage = 'starting',
      "heartbeatAt" = (now() AT TIME ZONE 'UTC'), "startedAt" = COALESCE("startedAt", (now() AT TIME ZONE 'UTC')), "updatedAt" = (now() AT TIME ZONE 'UTC')
    WHERE id = (SELECT id FROM "CreativeJob" WHERE status = 'queued' AND "ownerId" = ${w.ownerId} AND kind = ANY(${input.kinds})
        AND (kind <> 'write' OR ${!input.models?.length} OR NOT (payload ? 'model') OR payload->>'model' = ANY(${input.models ?? []}))
      ORDER BY "createdAt" ASC LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING *`;
  const j = rows[0];
  if (!j) return { paused: false, job: null };
  if (j.variantId) await prisma.videoVariant.updateMany({ where: { id: j.variantId }, data: { status: "rendering", startedAt: new Date() } });
  if (j.referenceId) await prisma.videoReference.updateMany({ where: { id: j.referenceId }, data: { status: "analysing" } });
  return { paused: false, job: { id: j.id, kind: j.kind, payload: j.payload } };
}

/** The job, only while this worker holds it. */
async function held(w: CreativeWorker, id: string): Promise<CreativeJob> {
  const j = await prisma.creativeJob.findFirst({ where: { id, workerId: w.id, status: "running" } });
  if (!j) throw new AppError("This job is no longer yours (cancelled, or given to another computer).", 409, "creative_not_held");
  return j;
}

export async function reportProgress(w: CreativeWorker, id: string, input: { progress: number; stage: string }) {
  const r = await prisma.creativeJob.updateMany({ where: { id, workerId: w.id, status: "running" }, data: { progress: Math.max(0, Math.min(99, Math.round(input.progress))), stage: input.stage.slice(0, 80), heartbeatAt: new Date() } });
  await prisma.creativeWorker.update({ where: { id: w.id }, data: { lastSeenAt: new Date() } });
  return { stop: r.count === 0 };
}

export const uploadSchema = z.object({ filename: z.string().min(1).max(120), mimeType: z.enum(["video/mp4", "image/jpeg", "image/png", "application/pdf"]), sizeBytes: z.number().int().positive().max(300_000_000) });
export async function startWorkerUpload(w: CreativeWorker, id: string, input: z.infer<typeof uploadSchema>) {
  const j = await held(w, id);
  const { asset, uploadUrl } = await presignMediaUpload({ brandId: j.brandId, ...input });
  return { mediaId: asset.id, uploadUrl }; // null: this storage cannot sign, send the bytes to the app
}
export async function putWorkerUpload(w: CreativeWorker, id: string, mediaId: string, bytes: Buffer) {
  const j = await held(w, id);
  const a = await prisma.mediaAsset.findFirst({ where: { id: mediaId, brandId: j.brandId, status: "received" } });
  if (!a) throw new AppError("Upload not found.", 404, "not_found");
  await getStorage().put(a.storageKey, bytes, a.mimeType);
}

/** The file a job analyses. Only a file the owner marked as theirs or licensed ever gets here. */
export async function workerInput(w: CreativeWorker, id: string): Promise<{ bytes: Buffer; mimeType: string }> {
  const j = await held(w, id);
  if (j.kind === "measure") { const v = j.variantId ? await prisma.videoVariant.findFirst({ where: { id: j.variantId, project: { brandId: j.brandId } }, select: { mediaId: true } }) : null, m = v?.mediaId ? await prisma.mediaAsset.findFirst({ where: { id: v.mediaId, brandId: j.brandId, status: "ready" } }) : null; if (!m) throw new AppError("This job has no file.", 404, "not_found"); return { bytes: await getStorage().get(m.storageKey), mimeType: m.mimeType }; }
  const ref = j.referenceId ? await prisma.videoReference.findFirst({ where: { id: j.referenceId, brandId: j.brandId, rights: { in: ["owned", "licensed"] } } }) : null;
  const a = ref?.mediaId ? await prisma.mediaAsset.findFirst({ where: { id: ref.mediaId, brandId: j.brandId, status: "ready" } }) : null;
  if (!a) throw new AppError("This job has no file.", 404, "not_found");
  return { bytes: await getStorage().get(a.storageKey), mimeType: a.mimeType };
}

/** A clip used by the video this worker is filming, and only that. */
export async function workerFootage(w: CreativeWorker, id: string, mediaId: string): Promise<{ bytes: Buffer; mimeType: string }> {
  const j = await held(w, id), used = Object.values((j.payload as { footage?: Record<string, { mediaId?: string }> }).footage ?? {}).some((f) => f.mediaId === mediaId);
  const a = used ? await prisma.mediaAsset.findFirst({ where: { id: mediaId, brandId: j.brandId, status: "ready" } }) : null;
  if (!a) throw new AppError("This job does not use that clip.", 404, "not_found");
  return { bytes: await getStorage().get(a.storageKey), mimeType: a.mimeType };
}

export const completeSchema = z.object({
  text: z.string().max(200_000).optional(),
  model: z.string().max(200).optional(),
  videoMediaId: z.string().optional(),
  imageMediaId: z.string().optional(),
  /** A design job: the pictures in order, then the PDF when there is one. */
  mediaIds: z.array(z.string()).max(24).optional(),
  ms: z.number().int().nonnegative().optional(),
  report: z.record(z.string(), z.unknown()).optional(),
  analysis: z.record(z.string(), z.unknown()).optional(),
});

/** Compares what was measured on a new video with the videos the owner rejected for how they look. The same smallness or the same stillness is the same fault, whatever the score says. */
export async function likeRejected(brandId: string, look: LookReport): Promise<string | null> {
  const m = look.measured; if (!m) return null;
  // What an owner rejected for how it looks on a phone holds in every workspace of that owner: the size of a word does not depend on the client.
  // It starts from the owner and never reads another owner's rows. Rejections of what a piece says stay in their own workspace.
  const owner = (await prisma.brand.findUniqueOrThrow({ where: { id: brandId }, select: { ownerId: true } })).ownerId;
  const mem = await prisma.brainMemory.findMany({ where: { brand: { ownerId: owner }, kind: "rejected" }, orderBy: { createdAt: "desc" }, take: 80 });
  for (const x of mem) { const d = x.data as { reason?: string; look?: { medianWordPx?: number | null; longestStillSeconds?: number } | null } | null; if (!d?.look || !["visual", "unreadable", "same_again"].includes(d.reason ?? "")) continue;
    if (m.medianWordPx != null && d.look.medianWordPx != null && m.medianWordPx <= d.look.medianWordPx + 2) return `The typical word stands ${m.medianWordPx} px tall; in a video the owner rejected ("${x.text.slice(0, 90)}") it stood ${d.look.medianWordPx} px. It is the same fault.`;
    if (d.look.longestStillSeconds != null && d.look.longestStillSeconds >= 10 && m.longestStillSeconds >= d.look.longestStillSeconds * 0.8) return `The picture stands still for ${m.longestStillSeconds} s; in a video the owner rejected it stood still for ${d.look.longestStillSeconds} s. It is the same fault.`; }
  return null;
}
export interface LookReport { error?: string; rules?: { version: string; smallWordPx: number; maxSmallShare: number; maxStillSeconds: number; maxEmptyShare: number; maxSilenceSeconds: number }; measured?: { wordsRead: number; medianWordPx: number | null; tenthPercentileWordPx: number | null; smallWordShare: number | null; mostlySmallAt?: number[]; longestStillSeconds: number; stillFrom?: number; emptyShare: number | null; longestSilenceSeconds: number | null }; verdicts?: { readable: boolean | null; moving: boolean; filled: boolean | null; paced: boolean | null } }
/** The four things measured on the rendered video, as checks with the figures behind them. */
export function lookChecks(look: LookReport, scenes: Array<{ n?: number; start?: number; dur: number; type?: string }> = []): Array<{ name: string; ok: boolean; detail: string }> {
  if (look.error || !look.measured || !look.verdicts || !look.rules) return [{ name: "seen as on a phone", ok: false, detail: `The finished video could not be looked at on this worker${look.error ? `: ${look.error}` : ""}. It is not passed unseen.` }];
  const m = look.measured, v = look.verdicts, r = look.rules, pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
  // The second is turned into the scene it belongs to, so the owner knows which part to change.
  const scene = (t: number) => { const x = scenes.find((y) => y.start !== undefined && t >= y.start && t < y.start + y.dur); return x?.n ? `scene ${x.n}` : `${t} s`; };
  return [
    { name: "words readable on a phone", ok: v.readable !== false && v.readable !== null, detail: v.readable === null ? "No words could be read from the frames, so their size is not known." : `${m.wordsRead} words read from the frames: ${pct(m.smallWordShare)} are too small for a phone (limit ${pct(r.maxSmallShare)}); the typical word stands ${m.medianWordPx} px tall on the 1080-wide frame${v.readable ? "" : m.mostlySmallAt?.length ? `. Mostly small words in ${[...new Set(m.mostlySmallAt.map(scene))].slice(0, 6).join(", ")}: use fewer or shorter words there` : ""}.` },
    { name: "the picture keeps moving", ok: v.moving, detail: `The longest stretch with no change is ${m.longestStillSeconds} s${v.moving ? "" : `, ${scene(m.stillFrom ?? 0).startsWith("scene") ? "in" : "from"} ${scene(m.stillFrom ?? 0)}`} (limit ${r.maxStillSeconds} s).` },
    { name: "the frame is used", ok: v.filled !== false, detail: `${pct(m.emptyShare)} of the area a phone leaves free is flat background (limit ${pct(r.maxEmptyShare)}).` },
    { name: "no dead air", ok: v.paced !== false, detail: m.longestSilenceSeconds === null ? "The sound could not be measured." : `The longest silence is ${m.longestSilenceSeconds} s (limit ${r.maxSilenceSeconds} s).` },
  ];
}
interface RenderReport { duration?: number; probe?: { video?: { width: number; height: number } | null; audio?: unknown; duration?: number | null; loudnessLufs?: number | null }; narration?: { voice?: string; worstLetterErrorRate?: number }; qc?: Record<string, boolean>; scenes?: Array<{ type: string; dur: number; narration?: { text?: string; spoken?: string; seconds: number } | null }> }

/** The line the voice did not say clearly, so the owner knows what to reword. */
function unclear(report: unknown): string {
  const lines = ((report as { scenes?: Array<{ narration?: { text?: string; heardBack?: string; letterErrorRate?: number } }> } | null)?.scenes ?? []).map((x) => x.narration).filter((n): n is { text: string; heardBack: string; letterErrorRate: number } => Boolean(n?.text) && typeof n?.letterErrorRate === "number");
  const worst = lines.sort((a, b) => b.letterErrorRate - a.letterErrorRate)[0];
  return worst ? `. Not clear: “${worst.text.slice(0, 120)}” was heard as “${String(worst.heardBack).slice(0, 120)}”. English words and abbreviations are often the cause.` : "";
}
export async function completeCreativeJob(w: CreativeWorker, id: string, input: z.infer<typeof completeSchema>) {
  const j = await held(w, id);
  const image = input.imageMediaId ? await finalizeMediaUpload(j.brandId, input.imageMediaId) : null;
  if (j.kind === "render") {
    if (!input.videoMediaId || !j.variantId) throw new AppError("The video is missing.", 400, "creative_no_video");
    const m = await finalizeMediaUpload(j.brandId, input.videoMediaId);
    if (m.status !== "ready") throw new AppError(m.error ?? "The video could not be stored.", 422, "creative_bad_video");
    const r = (input.report ?? {}) as RenderReport, q = r.qc ?? {}, heard = r.narration?.worstLetterErrorRate;
    const checks = [
      { name: "size", ok: q.resolution === true, detail: `${r.probe?.video?.width ?? "?"}×${r.probe?.video?.height ?? "?"}` },
      { name: "length", ok: q.lengthOk === true, detail: `${r.probe?.duration ?? "?"} s` },
      { name: "sound", ok: q.hasAudio === true && q.loudnessOk === true, detail: `${r.probe?.loudnessLufs ?? "?"} LUFS (target −14)` },
      { name: "narration", ok: q.narrationOk === true, detail: heard === undefined ? "not checked" : `listened back to: at most ${Math.round(heard * 100)}% of the letters differ in any line${q.narrationOk === true ? "" : unclear(input.report)}` },
    ];
    // Update 011 §9: the finished file as a phone shows it. Measured by the worker on the rendered video; a worker that could not measure says so and the video does not pass on silence.
    const look = (input.report as { look?: LookReport } | null)?.look;
    if (look) checks.push(...lookChecks(look, (r.scenes ?? []) as Array<{ n?: number; start?: number; dur: number }>));
    if (look?.measured) { const like = await likeRejected(j.brandId, look); if (like) checks.push({ name: "not like a rejected example", ok: false, detail: like }); }
    const ok = checks.every((c) => c.ok);
    await prisma.mediaAsset.update({ where: { id: m.id }, data: { width: r.probe?.video?.width ?? undefined, height: r.probe?.video?.height ?? undefined, durationMs: r.probe?.duration ? Math.round(r.probe.duration * 1000) : undefined } });
    const v = await prisma.videoVariant.update({ where: { id: j.variantId }, data: { status: ok ? "awaiting_approval" : "failed", qc: J({ ok, checks, ...(look ? { look } : {}), scenes: (r.scenes ?? []).map((x) => ({ type: x.type, dur: x.dur, ...(x.narration ? { seconds: x.narration.seconds, words: String(x.narration.spoken ?? x.narration.text ?? "").split(/\s+/).filter(Boolean).length } : {}) })) }), mediaId: m.id, thumbnailMediaId: image?.status === "ready" ? image.id : null, renderMs: input.ms, error: ok ? null : `Quality check failed: ${checks.filter((c) => !c.ok).map((c) => `${c.name} (${c.detail})`).join(", ")}`, finishedAt: new Date() } });
    await prisma.creativeJob.update({ where: { id: j.id }, data: { status: "succeeded", progress: 100, stage: null, finishedAt: new Date(), result: J(input.report ?? {}) } });
    const { settleProject } = await import("./studio");
    await settleProject(v.projectId);
    return { status: v.status };
  }
  if (j.kind === "design") {
    if (!input.mediaIds?.length || !j.itemId) throw new AppError("The designed files are missing.", 400, "creative_no_design");
    const files = [];
    for (const id of input.mediaIds) { const m = await finalizeMediaUpload(j.brandId, id); if (m.status !== "ready") throw new AppError(m.error ?? "A designed file could not be stored.", 422, "creative_bad_design"); files.push(m.id); }
    await prisma.creativeJob.update({ where: { id: j.id }, data: { status: "succeeded", progress: 100, stage: null, finishedAt: new Date(), result: J({ files: files.length, ms: input.ms ?? null }) } });
    const { designDone } = await import("./campaign");
    await designDone(j.itemId, files);
    return { status: "designed" };
  }
  if (j.kind === "write" && (j.payload as { editorialRunId?: string }).editorialRunId) {   // an answer for the editorial director
    if (!input.text?.trim()) throw new AppError("The answer is missing.", 400, "creative_no_text");
    await prisma.creativeJob.update({ where: { id: j.id }, data: { status: "succeeded", progress: 100, stage: null, finishedAt: new Date(), result: J({ model: input.model ?? null, ms: input.ms ?? null, characters: input.text.length }) } });
    const { saveEditorialAnswer } = await import("./editorial");
    await saveEditorialAnswer(String((j.payload as { editorialRunId: string }).editorialRunId), String((j.payload as { step?: string }).step ?? "propose"), input.text, `local: ${input.model ?? "model"}`, input.ms ?? 0);
    return { status: "written" };
  }
  if (j.kind === "write" && j.campaignId) {
    if (!input.text?.trim()) throw new AppError("The answer is missing.", 400, "creative_no_text");
    await prisma.creativeJob.update({ where: { id: j.id }, data: { status: "succeeded", progress: 100, stage: null, finishedAt: new Date(), result: J({ model: input.model ?? null, ms: input.ms ?? null, characters: input.text.length }) } });
    const { saveCampaignAnswer } = await import("./campaign");
    await saveCampaignAnswer(j.campaignId, String((j.payload as { step?: string }).step ?? "plan"), input.text, input.model ?? "local model", input.ms ?? 0);
    return { status: "written" };
  }
  if (j.kind === "write") {
    if (!input.text?.trim() || !j.projectId) throw new AppError("The answer is missing.", 400, "creative_no_text");
    await prisma.creativeJob.update({ where: { id: j.id }, data: { status: "succeeded", progress: 100, stage: null, finishedAt: new Date(), result: J({ model: input.model ?? null, ms: input.ms ?? null, characters: input.text.length }) } });
    const { saveLocalAnswer } = await import("./studio");
    await saveLocalAnswer(j.projectId, String((j.payload as { step?: string }).step ?? "plan1"), input.text, input.model ?? "local model", input.ms ?? 0);
    return { status: "written" };
  }
  if (j.kind === "measure") {   // Update 011: a video rendered before the measurements existed is looked at now. Its state is not changed; what was measured is added.
    const look = (input.report as { look?: LookReport } | null)?.look; if (!look || !j.variantId) throw new AppError("The measurements are missing.", 400, "creative_no_look");
    const v = await prisma.videoVariant.findUniqueOrThrow({ where: { id: j.variantId } }), q = (v.qc ?? {}) as { ok?: boolean; checks?: Array<{ name: string; ok: boolean; detail?: string }> }, names = new Set(["words readable on a phone", "the picture keeps moving", "the frame is used", "no dead air", "seen as on a phone"]);
    await prisma.videoVariant.update({ where: { id: v.id }, data: { qc: J({ ...q, checks: [...(q.checks ?? []).filter((c) => !names.has(c.name)), ...lookChecks(look)], look, measuredLater: new Date().toISOString() }) } });
    await prisma.creativeJob.update({ where: { id: j.id }, data: { status: "succeeded", progress: 100, stage: null, finishedAt: new Date(), result: J({ look }) } });
    return { status: "measured" };
  }
  if (!input.analysis || !j.referenceId) throw new AppError("The analysis is missing.", 400, "creative_no_analysis");
  await prisma.videoReference.update({ where: { id: j.referenceId }, data: { status: "analysed", analysis: J(input.analysis), sheetMediaId: image?.status === "ready" ? image.id : null, error: null } });
  await prisma.creativeJob.update({ where: { id: j.id }, data: { status: "succeeded", progress: 100, stage: null, finishedAt: new Date() } });
  await notify({ brandId: j.brandId, level: "info", title: "Video analysis ready", link: "/viral" });
  return { status: "analysed" };
}

export async function failCreativeJob(w: CreativeWorker, id: string, message: string, permanent: boolean) {
  const j = await held(w, id);
  const dead = permanent || j.attempts >= j.maxAttempts;
  await prisma.creativeJob.update({ where: { id: j.id }, data: dead ? { status: "failed", error: message.slice(0, 1000), finishedAt: new Date(), stage: null } : { status: "queued", error: message.slice(0, 1000), workerId: null, heartbeatAt: null, stage: null, progress: 0 } });
  if (dead) await reflect(j, "failed", message);
  return { retry: !dead };
}

/** Asks a worker to look at a finished video that was rendered before the measurements existed. */
export async function measureVariant(userId: string, variantId: string) {
  const v = await prisma.videoVariant.findFirst({ where: { id: variantId, project: { brand: { ownerId: userId } } }, include: { project: { select: { brandId: true, id: true } } } });
  if (!v || !v.mediaId) throw new AppError("That video was not found or has no file.", 404, "not_found");
  const open = await prisma.creativeJob.findFirst({ where: { variantId, kind: "measure", status: { in: ["queued", "running"] } } });
  return open ?? enqueueCreative({ ownerId: userId, brandId: v.project.brandId, kind: "measure", variantId, projectId: v.project.id, payload: {} });
}
