/**
 * AI video generators behind one interface. Adding a provider means adding one entry here.
 *
 * Money rules, enforced in this file and nowhere else bypassed:
 *   1. Every outside provider is off until the owner turns it on, and the monthly limit starts at $0.
 *   2. A clip is first only estimated. It is sent after the owner approves that exact price.
 *   3. The month's approved total can never pass the limit.
 *   4. A send whose outcome is unknown is never repeated (it could be charged twice).
 *   5. A provider with no verified price for the request is refused, not guessed.
 * Request formats and prices were read from each provider's own documentation on 22 Dec 2026
 * (docs/research/video-generators.md). None of the paid adapters has been run with a real key.
 */
import { z } from "zod";
import { prisma, type Prisma, type VideoGeneration } from "@sm/db";
import { http } from "@sm/integrations";
import { AppError } from "./connections";
import { audit, notify } from "./audit";
import { enqueue, PermanentJobError, RetryableJobError } from "./queue";
import { getSecretSetting, getSetting, setSecretSetting, setSetting } from "./settings";
import { getVideoKey } from "./video";
import { addGeneratedClip } from "./footage";

export interface GenRequest { model: string; prompt: string; seconds: number; aspectRatio: "9:16" | "16:9" | "1:1"; resolution: string }
export interface GenJob { remoteId: string; pollUrl?: string | null }
export type GenState = { state: "running" } | { state: "failed"; error: string; costUsd?: number | null } | { state: "done"; url?: string; bytes?: Buffer; costUsd?: number | null };
export interface GenModel { id: string; name: string; seconds: [number, number]; resolutions: string[] }
export interface Generator {
  id: string; label: string; site: string;
  /** external: pays an outside service. local: the owner's own graphics card, free. */
  kind: "external" | "local";
  models(key: string): Promise<GenModel[]>;
  /** Exact price for this request, with where the price comes from. Throws when none is known. */
  price(r: GenRequest, key: string): Promise<{ usd: number; source: string }>;
  submit(r: GenRequest, key: string, idempotencyKey: string): Promise<GenJob>;
  poll(j: GenJob, key: string): Promise<GenState>;
}

const usd = (n: number) => Math.ceil(n * 100 - 1e-9) / 100; // never understated
const noPrice = (label: string, r: GenRequest) => new AppError(`${label} has no verified price for ${r.model} at ${r.resolution}, so iGerald will not start it.`, 422, "gen_no_price");
class Rejected extends Error {} // the provider answered and refused: nothing was started
const refused = (label: string, status: number, msg?: string) => { const why = status === 401 || status === 403 ? "refused the key" : status === 402 || status === 429 ? "has no credit left or is limiting requests" : `answered ${status}`; return new Rejected(`${label} ${why}${msg ? `: ${msg.slice(0, 200)}` : ""}.`); };
const cents = (skus: Record<string, unknown>, keys: string[], by: number) => { for (const k of keys) { const n = Number(skus[k]); if (skus[k] !== undefined && Number.isFinite(n)) return n * by; } return null; };

/** Dollars per second of silent video at a resolution, from OpenRouter's own price list. Null when it has no per-second price. */
export function openrouterPerSecond(skus: Record<string, unknown>, res: string): number | null {
  const r = res.toLowerCase();
  // A price that names another resolution must never be used for this one, so only exact keys and unsuffixed ones count.
  const exact = cents(skus, [`duration_seconds_without_audio_${r}`, `duration_seconds_${r}`, `duration_seconds_with_audio_${r}`, `video_output_seconds_${r}`], 1) ?? cents(skus, [`cents_per_video_output_second_${r}`, `cents_per_second_output_${r}`, `cents_per_second_output_high_${r}`], 0.01);
  if (exact !== null) return exact;
  if (r === "4k" || r === "2k") return null;
  const plain = [cents(skus, ["duration_seconds_without_audio"], 1), cents(skus, ["duration_seconds"], 1), cents(skus, ["duration_seconds_with_audio"], 1), cents(skus, ["cents_per_second_output"], 0.01)].filter((x): x is number => x !== null);
  return plain.length ? plain[0]! : null;
}

const OR = "https://openrouter.ai/api/v1";
type OrModel = { id: string; name?: string; supported_durations?: number[]; supported_resolutions?: string[]; supported_aspect_ratios?: string[]; supported_tasks?: string[]; pricing_skus?: Record<string, unknown> };
const orModels = async (key: string) => { const r = await http<{ data?: OrModel[] }>(`${OR}/videos/models`, { headers: { authorization: `Bearer ${key}` }, timeoutMs: 20_000 }); if (r.status !== 200) throw refused("OpenRouter", r.status); return r.data.data ?? []; };

const openrouter: Generator = {
  id: "openrouter", label: "OpenRouter", site: "https://openrouter.ai", kind: "external",
  async models(key) { return (await orModels(key)).filter((m) => m.supported_aspect_ratios?.includes("9:16") && (m.supported_durations ?? []).some((d) => d > 0) && (m.supported_resolutions ?? ["720p"]).some((r) => openrouterPerSecond(m.pricing_skus ?? {}, r) !== null)).map((m) => { const d = m.supported_durations!.filter((x) => x > 0); return { id: m.id, name: m.name ?? m.id, seconds: [Math.min(...d), Math.max(...d)], resolutions: (m.supported_resolutions ?? ["720p"]).filter((r) => openrouterPerSecond(m.pricing_skus ?? {}, r) !== null) }; }); },
  async price(r, key) {
    const m = (await orModels(key)).find((x) => x.id === r.model); if (!m) throw new AppError("OpenRouter does not offer that model now.", 404, "gen_model_unknown");
    if (m.supported_durations?.length && !m.supported_durations.includes(r.seconds)) throw new AppError(`${m.name ?? m.id} makes clips of ${m.supported_durations.filter((d) => d > 0).join(", ")} seconds.`, 422, "gen_bad_length");
    const p = openrouterPerSecond(m.pricing_skus ?? {}, r.resolution); if (p === null) throw noPrice("OpenRouter", r);
    return { usd: usd(p * r.seconds), source: "OpenRouter's live price list" };
  },
  async submit(r, key) { const x = await http<{ id?: string; polling_url?: string; error?: { message?: string } }>(`${OR}/videos`, { method: "POST", headers: { authorization: `Bearer ${key}` }, json: { model: r.model, prompt: r.prompt, duration: r.seconds, resolution: r.resolution, aspect_ratio: r.aspectRatio }, timeoutMs: 60_000 }); if (x.status >= 400 && x.status < 500) throw refused("OpenRouter", x.status, x.data?.error?.message); if (!x.data?.id) throw new Error("no job id"); return { remoteId: x.data.id, pollUrl: x.data.polling_url?.startsWith(`${OR}/`) ? x.data.polling_url : null }; },
  async poll(j, key) { const x = await http<{ status?: string; unsigned_urls?: string[]; error?: string; usage?: { cost?: number } }>(j.pollUrl ?? `${OR}/videos/${encodeURIComponent(j.remoteId)}`, { headers: { authorization: `Bearer ${key}` }, timeoutMs: 30_000 }); const s = x.data?.status; return s === "completed" && x.data.unsigned_urls?.[0] ? { state: "done", url: x.data.unsigned_urls[0], costUsd: x.data.usage?.cost ?? null } : ["failed", "cancelled", "expired"].includes(s ?? "") ? { state: "failed", error: x.data.error ?? s! } : { state: "running" }; },
};

const RW = { "x-runway-version": "2024-11-06" };
const runway: Generator = {
  id: "runway", label: "Runway", site: "https://dev.runwayml.com", kind: "external",
  async models() { return [{ id: "gen4.5", name: "Gen-4.5", seconds: [2, 10], resolutions: ["720p"] }]; },
  async price(r) { if (r.model !== "gen4.5" || r.resolution !== "720p") throw noPrice("Runway", r); return { usd: usd(0.12 * r.seconds), source: "Runway's price list: 12 credits a second at $0.01, before sales tax" }; },
  async submit(r, key) { const x = await http<{ id?: string; error?: string }>("https://api.dev.runwayml.com/v1/text_to_video", { method: "POST", headers: { authorization: `Bearer ${key}`, ...RW }, json: { model: r.model, promptText: r.prompt.slice(0, 1000), ratio: r.aspectRatio === "16:9" ? "1280:720" : "720:1280", duration: r.seconds }, timeoutMs: 60_000 }); if (x.status >= 400 && x.status < 500) throw refused("Runway", x.status, x.data?.error); if (!x.data?.id) throw new Error("no task id"); return { remoteId: x.data.id }; },
  async poll(j, key) { const x = await http<{ status?: string; output?: string[]; failure?: string; cost?: number | { credits?: number } }>(`https://api.dev.runwayml.com/v1/tasks/${encodeURIComponent(j.remoteId)}`, { headers: { authorization: `Bearer ${key}`, ...RW }, timeoutMs: 30_000 }); const c = typeof x.data?.cost === "object" ? x.data.cost?.credits : x.data?.cost, costUsd = typeof c === "number" ? c * 0.01 : null; return x.data?.status === "SUCCEEDED" && x.data.output?.[0] ? { state: "done", url: x.data.output[0], costUsd } : ["FAILED", "CANCELLED"].includes(x.data?.status ?? "") ? { state: "failed", error: x.data.failure ?? x.data.status!, costUsd } : { state: "running" }; },
};

const KLING: Record<string, { name: string; path: string; per: Record<string, number> }> = { "kling-4.0": { name: "Kling 4.0", path: "kling-4.0", per: { "720p": 0.157, "1080p": 0.235 } } };
const kling: Generator = {
  id: "kling", label: "Kling", site: "https://kling.ai/dev", kind: "external",
  async models() { return Object.entries(KLING).map(([id, m]) => ({ id, name: m.name, seconds: [3, 30], resolutions: Object.keys(m.per) })); },
  async price(r) { const p = KLING[r.model]?.per[r.resolution]; if (!p) throw noPrice("Kling", r); return { usd: usd(p * r.seconds), source: "Kling's developer price list" }; },
  async submit(r, key, idem) { const x = await http<{ code?: number; message?: string; data?: { id?: string } }>(`https://api-singapore.klingai.com/text-to-video/${KLING[r.model]!.path}`, { method: "POST", headers: { authorization: `Bearer ${key}` }, json: { prompt: r.prompt, settings: { resolution: r.resolution, aspect_ratio: r.aspectRatio, duration: r.seconds }, options: { external_task_id: idem } }, timeoutMs: 60_000 }); if ((x.status >= 400 && x.status < 500) || (x.data?.code && x.data.code !== 0)) throw refused("Kling", x.status, x.data?.message); if (!x.data?.data?.id) throw new Error("no task id"); return { remoteId: x.data.data.id }; },
  async poll(j, key) { const x = await http<{ data?: Array<{ status?: string; message?: string; outputs?: Array<{ type?: string; url?: string }>; billing?: Array<{ charge_type?: string; amount?: string; currency?: string }> }> }>(`https://api-singapore.klingai.com/tasks?task_ids=${encodeURIComponent(j.remoteId)}`, { headers: { authorization: `Bearer ${key}` }, timeoutMs: 30_000 }); const t = x.data?.data?.[0], b = t?.billing?.find((y) => y.charge_type === "cash" && y.currency === "USD"), url = t?.outputs?.find((o) => o.type === "video")?.url; return t?.status === "succeeded" && url ? { state: "done", url, costUsd: b ? Number(b.amount) : null } : t?.status === "failed" ? { state: "failed", error: t.message ?? "failed" } : { state: "running" }; },
};

const HF = "https://api.higgsfield.ai", hfAuth = (key: string) => ({ authorization: `Key ${key}` });
const higgsfield: Generator = {
  id: "higgsfield", label: "Higgsfield", site: "https://console.higgsfield.ai", kind: "external",
  async models() { return [{ id: "alibaba/happy-wan/text-to-video", name: "Happy Wan", seconds: [2, 45], resolutions: ["480p", "720p", "1080p"] }]; },
  async price(r, key) { const x = await http<{ usd?: string }>(`${HF}/estimate/${r.model}`, { method: "POST", headers: hfAuth(key), json: hfBody(r), timeoutMs: 20_000 }); if (x.status !== 200) throw refused("Higgsfield", x.status); const n = Number(x.data.usd); if (!(n > 0)) throw noPrice("Higgsfield", r); return { usd: usd(n), source: "Higgsfield's own estimate for this request" }; },
  async submit(r, key, idem) { const x = await http<{ request_id?: string; status_url?: string; detail?: string }>(`${HF}/${r.model}`, { method: "POST", headers: { ...hfAuth(key), "idempotency-key": idem }, json: hfBody(r), timeoutMs: 60_000 }); if (x.status >= 400 && x.status < 500) throw refused("Higgsfield", x.status, String(x.data?.detail ?? "")); if (!x.data?.request_id) throw new Error("no request id"); return { remoteId: x.data.request_id, pollUrl: x.data.status_url?.startsWith(`${HF}/`) ? x.data.status_url : null }; },
  async poll(j, key) { const x = await http<{ status?: string; video?: { url?: string }; error?: string }>(j.pollUrl ?? `${HF}/requests/${encodeURIComponent(j.remoteId)}/status`, { headers: hfAuth(key), timeoutMs: 30_000 }); const s = x.data?.status; return s === "completed" && x.data.video?.url ? { state: "done", url: x.data.video.url, costUsd: null } : ["failed", "nsfw", "canceled"].includes(s ?? "") ? { state: "failed", error: x.data.error ?? s!, costUsd: 0 } : { state: "running" }; },
};
const hfBody = (r: GenRequest) => ({ prompt: r.prompt, duration: r.seconds, resolution: r.resolution, aspect_ratio: r.aspectRatio, generate_audio: false });

export const GENERATORS: Generator[] = [openrouter, runway, kling, higgsfield];
export const generator = (id: string): Generator => { const g = GENERATORS.find((x) => x.id === id); if (!g) throw new AppError("Unknown video provider.", 404, "gen_unknown"); return g; };

// ---------------------------------------------------------------------------------------------
// Settings: key, on/off, monthly limit
// ---------------------------------------------------------------------------------------------

const keyName = (id: string) => `gen.${id}.key`;
async function keyOf(id: string): Promise<string | null> { return (await getSecretSetting(keyName(id))) ?? (id === "openrouter" ? await getVideoKey() : null); }
export async function monthlyLimit(): Promise<number> { const n = await getSetting<number>("gen.monthlyLimitUsd"); return typeof n === "number" && n > 0 ? n : 0; }
/** Everything approved this calendar month counts, whether or not the provider has reported the final cost. */
export async function approvedThisMonth(db: Prisma.TransactionClient = prisma): Promise<number> { const d = new Date(), from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); const rows = await db.videoGeneration.findMany({ where: { approvedAt: { gte: from } }, select: { approvedUsd: true, costUsd: true, status: true } }); return rows.reduce((t, r) => t + (r.status === "failed" && r.costUsd === 0 ? 0 : Math.max(r.approvedUsd ?? 0, r.costUsd ?? 0)), 0); }
export async function listGenerations(userId: string, brandId: string) { return prisma.videoGeneration.findMany({ where: { brandId, brand: { ownerId: userId } }, orderBy: { createdAt: "desc" }, take: 10 }); }
export async function generatorStatus() { const on = (await getSetting<Record<string, boolean>>("gen.enabled")) ?? {}; return { limitUsd: await monthlyLimit(), usedUsd: Math.round((await approvedThisMonth()) * 100) / 100, providers: await Promise.all(GENERATORS.map(async (g) => ({ id: g.id, label: g.label, site: g.site, hasKey: Boolean(await keyOf(g.id)), enabled: on[g.id] === true }))) }; }

export const generatorSettingsSchema = z.object({ provider: z.string().optional(), key: z.string().trim().max(400).optional(), enabled: z.boolean().optional(), limitUsd: z.number().min(0).max(1000).optional() });
export async function saveGeneratorSettings(userId: string, i: z.infer<typeof generatorSettingsSchema>) {
  if (i.limitUsd !== undefined) await setSetting("gen.monthlyLimitUsd", i.limitUsd);
  if (i.provider) {
    const g = generator(i.provider);
    if (i.key !== undefined) { if (i.key && g.id === "higgsfield" && !/^[^:\s]+:[^:\s]+$/.test(i.key)) throw new AppError("Higgsfield needs the key ID and the secret, joined by a colon.", 422, "gen_bad_key"); await setSecretSetting(keyName(g.id), i.key || null); }
    if (i.enabled !== undefined) await setSetting("gen.enabled", { ...((await getSetting<Record<string, boolean>>("gen.enabled")) ?? {}), [g.id]: i.enabled });
  }
  await audit({ actorUserId: userId, action: "generators.settings", details: { provider: i.provider ?? null, keyChanged: i.key !== undefined, enabled: i.enabled ?? null, limitUsd: i.limitUsd ?? null } });
}

// ---------------------------------------------------------------------------------------------
// Estimate → approve → make
// ---------------------------------------------------------------------------------------------

export const estimateSchema = z.object({ brandId: z.string().min(1), provider: z.string(), model: z.string().max(200), prompt: z.string().trim().min(10).max(1500), seconds: z.number().int().min(2).max(15), aspectRatio: z.enum(["9:16", "16:9", "1:1"]).default("9:16"), resolution: z.string().max(8).default("720p") });
async function ready(id: string) { const g = generator(id), key = await keyOf(id); if (!key) throw new AppError(`Add a ${g.label} key first.`, 412, "gen_no_key"); if (((await getSetting<Record<string, boolean>>("gen.enabled")) ?? {})[id] !== true) throw new AppError(`${g.label} is switched off. Turn it on in Settings → AI video.`, 412, "gen_off"); return { g, key }; }

export async function generatorModels(id: string): Promise<GenModel[]> { const { g, key } = await ready(id); return g.models(key).catch((e: Error) => { throw e instanceof Rejected ? new AppError(e.message, 502, "gen_refused") : e; }); }

export async function estimateGeneration(userId: string, i: z.infer<typeof estimateSchema>): Promise<VideoGeneration> {
  const b = await prisma.brand.findFirst({ where: { id: i.brandId, ownerId: userId, archivedAt: null } }); if (!b) throw new AppError("Workspace not found.", 404, "not_found");
  const { g, key } = await ready(i.provider), p = await g.price(i, key).catch((e: Error) => { throw e instanceof Rejected ? new AppError(e.message, 502, "gen_refused") : e; });
  return prisma.videoGeneration.create({ data: { brandId: b.id, createdById: userId, provider: g.id, model: i.model, prompt: i.prompt, seconds: i.seconds, aspectRatio: i.aspectRatio, resolution: i.resolution, estimateUsd: p.usd, priceSource: p.source } });
}

/** The only door to spending. The owner confirms the price they were shown. */
export async function approveGeneration(userId: string, id: string, confirmedUsd: number): Promise<VideoGeneration> {
  const v = await prisma.videoGeneration.findFirst({ where: { id, brand: { ownerId: userId, archivedAt: null } } }); if (!v) throw new AppError("Not found.", 404, "not_found");
  if (v.status !== "estimated") throw new AppError("This clip was already decided.", 409, "gen_decided");
  if (Date.now() - v.createdAt.getTime() > 30 * 60_000) throw new AppError("This price is more than 30 minutes old. Ask for a new one.", 409, "gen_stale");
  if (Math.abs(confirmedUsd - v.estimateUsd) > 0.001) throw new AppError(`The price is $${v.estimateUsd.toFixed(2)}. Confirm that amount.`, 409, "gen_price_changed");
  await ready(v.provider);
  const limit = await monthlyLimit();
  const ok = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7203001)`; // two approvals at once must not both fit under the limit
    const used = await approvedThisMonth(tx);
    if (used + v.estimateUsd > limit + 1e-9) throw new AppError(limit === 0 ? "Your monthly limit for AI video is $0, so nothing can be bought. Raise it in Settings → AI video." : `This would pass your monthly limit of $${limit.toFixed(2)} ($${used.toFixed(2)} already approved).`, 402, "gen_over_limit");
    return (await tx.videoGeneration.updateMany({ where: { id, status: "estimated" }, data: { status: "approved", approvedUsd: v.estimateUsd, approvedAt: new Date() } })).count;
  });
  if (!ok) throw new AppError("This clip was already decided.", 409, "gen_decided");
  await audit({ actorUserId: userId, brandId: v.brandId, action: "generation.approved", targetType: "video_generation", targetId: id, details: { provider: v.provider, model: v.model, usd: v.estimateUsd } });
  await enqueue("generation_run", { id }, { dedupeKey: `generation:${id}`, brandId: v.brandId, maxAttempts: 200 });
  return prisma.videoGeneration.findUniqueOrThrow({ where: { id } });
}

const stop = async (v: VideoGeneration, status: "failed" | "uncertain", error: string, costUsd?: number | null) => { await prisma.videoGeneration.update({ where: { id: v.id }, data: { status, error: error.slice(0, 500), ...(costUsd !== undefined ? { costUsd } : {}) } }); await notify({ brandId: v.brandId, level: "warning", title: status === "uncertain" ? "Check an AI clip with its provider" : "AI clip could not be made", body: error, link: "/footage" }); };

export async function generationRunJob(id: string) {
  const v = await prisma.videoGeneration.findUnique({ where: { id } });
  if (!v || !["approved", "submitting", "generating"].includes(v.status) || !v.approvedUsd) return { skipped: true };
  const g = generator(v.provider), key = await keyOf(v.provider);
  if (!key) { await stop(v, v.status === "approved" ? "failed" : "uncertain", "The provider's key was removed."); throw new PermanentJobError("no key"); }
  if (v.status === "submitting") { await stop(v, "uncertain", `Sending to ${g.label} was interrupted. It may have been charged, so it was not sent again. Check your ${g.label} account.`); throw new PermanentJobError("uncertain"); }
  if (v.status === "approved") {
    if (!(await prisma.videoGeneration.updateMany({ where: { id, status: "approved" }, data: { status: "submitting" } })).count) return { skipped: true };
    try {
      const j = await g.submit({ model: v.model, prompt: v.prompt, seconds: v.seconds, aspectRatio: v.aspectRatio as GenRequest["aspectRatio"], resolution: v.resolution }, key, v.id);
      await prisma.videoGeneration.update({ where: { id }, data: { status: "generating", remoteId: j.remoteId, pollUrl: j.pollUrl ?? null } });
    } catch (e) {
      const no = e instanceof Rejected;
      await stop(v, no ? "failed" : "uncertain", no ? (e as Error).message : `${g.label} did not confirm the clip (${(e as Error).message}). It may have been charged, so it was not sent again. Check your ${g.label} account.`, no ? 0 : undefined);
      throw new PermanentJobError((e as Error).message);
    }
    throw new RetryableJobError("being made", 20);
  }
  const s = await g.poll({ remoteId: v.remoteId!, pollUrl: v.pollUrl }, key);
  if (s.state === "running") { if (Date.now() - v.approvedAt!.getTime() > 90 * 60_000) { await stop(v, "uncertain", `${g.label} has not finished after 90 minutes. Check your ${g.label} account.`); throw new PermanentJobError("too slow"); } throw new RetryableJobError("being made", 20); }
  if (s.state === "failed") { await stop(v, "failed", `${g.label}: ${s.error}`, s.costUsd); return { failed: s.error }; }
  const clip = await addGeneratedClip(v, s, g.label);
  await prisma.videoGeneration.update({ where: { id }, data: { status: "done", clipId: clip.id, costUsd: s.costUsd ?? v.approvedUsd, error: null } });
  await notify({ brandId: v.brandId, level: "info", title: "AI clip ready", link: "/footage" });
  return { clipId: clip.id };
}
