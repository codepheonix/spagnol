/**
 * The workspace's real footage, and the choice of a clip for each filmed beat of a script.
 *
 * Choosing by meaning happens twice: the AI that writes the script sees what every clip in the
 * library shows and can name one; for the rest it describes what must be seen, and that description
 * is matched against the library and then the connected stock libraries. A beat with no fitting
 * picture is reported as missing. It is never filled with something unrelated.
 */
import { z } from "zod";
import { prisma, type FootageClip, type Prisma, type VideoGeneration } from "@sm/db";
import { demoLogSchema, type DemoLog } from "./education";
import { AppError } from "./connections";
import { audit } from "./audit";
import { createMediaFromBytes } from "./media";
import { probeVideo } from "./video-template";
import { downloadStock, matchScore, rankStock, searchStock, STOCK, stockStatus, type StockClip, type StockId } from "./stock";
import { getStorage } from "@sm/media";

export const FOOTAGE_MODES = {
  local: "Free local rendering: drawn scenes, your own clips and recordings of your website",
  stock: "Stock footage: your clips first, then licensed stock",
  local_ai: "Local AI: clips made on your own graphics card",
  external_ai: "Outside AI: clips bought one by one, each price approved by you",
  hybrid: "Hybrid: your clips, stock, then clips already made with AI",
} as const;
export type FootageMode = keyof typeof FOOTAGE_MODES;

async function brandOf(userId: string, brandId: string) { const b = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId, archivedAt: null } }); if (!b) throw new AppError("Workspace not found.", 404, "not_found"); return b; }

export const addClipSchema = z.object({
  brandId: z.string().min(1), mediaId: z.string().min(1),
  shows: z.string().trim().min(5, "Say in a few words what the clip shows.").max(300),
  rights: z.enum(["mine", "licensed"]),
  /** For a screen recording: the recorder's log of actions, as its JSON text. */ steps: z.string().max(200_000).optional(),
  licence: z.string().trim().max(120).optional(), sourceUrl: z.string().url().startsWith("https://").max(500).optional(), author: z.string().trim().max(120).optional(), creditRequired: z.boolean().default(false),
}).refine((x) => x.rights === "mine" || x.licence, { message: "Name the licence that lets you use it.", path: ["licence"] });

/** Adds an uploaded video to the library. The owner states the right to use it. */
export async function addUploadedClip(userId: string, i: z.infer<typeof addClipSchema>): Promise<FootageClip> {
  const b = await brandOf(userId, i.brandId);
  const m = await prisma.mediaAsset.findFirst({ where: { id: i.mediaId, brandId: b.id, status: "ready" } });
  if (!m?.mimeType.startsWith("video/")) throw new AppError("Add a finished video upload of this workspace.", 400, "bad_media");
  const p = await probeVideo(await getStorage().get(m.storageKey));
  if (!p.ok || !p.video || !p.durationSec || p.durationSec < 1.5) throw new AppError("That file does not play as a video of at least 1.5 seconds.", 422, "bad_video");
  let steps: DemoLog | null = null;
  if (i.steps) {
    let raw: unknown; try { raw = JSON.parse(i.steps); } catch { throw new AppError("The log of actions is not a JSON file.", 400, "bad_steps"); }
    const r = demoLogSchema.safeParse(raw); if (!r.success) throw new AppError(`The log of actions cannot be read: ${r.error.issues[0]?.path.join(".")} ${r.error.issues[0]?.message}`.slice(0, 300), 400, "bad_steps");
    if (r.data.steps.some((x) => x.t1 > p.durationSec! + 2)) throw new AppError("The log of actions is longer than the video. It belongs to another recording.", 400, "bad_steps");
    steps = r.data;
  }
  const c = await prisma.footageClip.upsert({ where: { brandId_source_externalId: { brandId: b.id, source: "upload", externalId: m.id } }, update: { shows: i.shows, ...(steps ? { steps: steps as unknown as Prisma.InputJsonValue } : {}) }, create: { ...(steps ? { steps: steps as unknown as Prisma.InputJsonValue } : {}), brandId: b.id, mediaId: m.id, source: "upload", externalId: m.id, sourceUrl: i.sourceUrl ?? null, author: i.author ?? null, licence: i.rights === "mine" ? "Own footage" : i.licence!, creditRequired: i.creditRequired, shows: i.shows, seconds: p.durationSec, width: p.width, height: p.height, createdById: userId } });
  await audit({ actorUserId: userId, brandId: b.id, action: "footage.added", targetType: "footage_clip", targetId: c.id, details: { source: "upload", licence: c.licence } });
  return c;
}

/** Copies a stock clip into the library with its licence. The clip is found again by the server, never taken from the browser. */
export async function addStockClip(userId: string, brandId: string, source: StockId, query: string, externalId: string): Promise<FootageClip> {
  await brandOf(userId, brandId);
  const s = (await searchStock(source, query)).find((x) => x.externalId === externalId);
  if (!s) throw new AppError("That clip is no longer in the results. Search again.", 404, "not_found");
  return storeStock(userId, brandId, s, query);
}
async function storeStock(userId: string, brandId: string, s: StockClip, wanted: string): Promise<FootageClip> {
  const old = await prisma.footageClip.findUnique({ where: { brandId_source_externalId: { brandId, source: s.source, externalId: s.externalId } } });
  if (old) return old;
  const bytes = await downloadStock(s), webm = bytes.subarray(0, 4).toString("hex") === "1a45dfa3";
  const p = await probeVideo(bytes); if (!p.ok || !p.video) throw new AppError("That stock file does not play.", 422, "bad_video");
  const m = await createMediaFromBytes({ brandId, filename: `${s.source}-${s.externalId}.${webm ? "webm" : "mp4"}`, mimeType: webm ? "video/webm" : "video/mp4", bytes, altText: s.title });
  if (m.status !== "ready") throw new AppError(m.error ?? "The clip could not be stored.", 502, "storage");
  const c = await prisma.footageClip.create({ data: { brandId, mediaId: m.id, source: s.source, externalId: s.externalId, sourceUrl: s.pageUrl, author: s.author, authorUrl: s.authorUrl, licence: s.licence, licenceUrl: s.licenceUrl, creditRequired: s.creditRequired, shows: `${s.title}. ${wanted}`.slice(0, 300), seconds: p.durationSec ?? s.seconds, width: p.width, height: p.height, createdById: userId } });
  await audit({ actorUserId: userId, brandId, action: "footage.added", targetType: "footage_clip", targetId: c.id, details: { source: s.source, licence: s.licence, page: s.pageUrl } });
  return c;
}

/** Files an AI-made clip in the library. Its origin is part of the record. */
export async function addGeneratedClip(v: VideoGeneration, r: { url?: string; bytes?: Buffer }, label: string): Promise<FootageClip> {
  let bytes = r.bytes;
  if (!bytes) { const u = new URL(r.url!); if (u.protocol !== "https:") throw new Error("The clip address is not secure."); const x = await fetch(u, { signal: AbortSignal.timeout(180_000) }); if (!x.ok) throw new Error(`The finished clip could not be downloaded (${x.status}).`); bytes = Buffer.from(await x.arrayBuffer()); }
  if (bytes.length > 300e6) throw new Error("The finished clip is too large.");
  const p = await probeVideo(bytes); if (!p.ok || !p.video) throw new Error("The finished clip does not play.");
  const m = await createMediaFromBytes({ brandId: v.brandId, filename: `ai-${v.id}.mp4`, mimeType: "video/mp4", bytes, altText: v.prompt.slice(0, 200) });
  if (m.status !== "ready") throw new Error(m.error ?? "The clip could not be stored.");
  return prisma.footageClip.upsert({ where: { brandId_source_externalId: { brandId: v.brandId, source: "generated", externalId: v.id } }, update: {}, create: { brandId: v.brandId, mediaId: m.id, source: "generated", externalId: v.id, author: `${label}, ${v.model}`, licence: "AI-generated for this workspace", shows: v.prompt.slice(0, 300), seconds: p.durationSec, width: p.width, height: p.height, createdById: v.createdById } });
}

export async function listClips(userId: string, brandId: string) { await brandOf(userId, brandId); return prisma.footageClip.findMany({ where: { brandId }, orderBy: { createdAt: "desc" }, take: 200 }); }
export async function updateClip(userId: string, id: string, shows: string) { const r = await prisma.footageClip.updateMany({ where: { id, brand: { ownerId: userId } }, data: { shows: shows.trim().slice(0, 300) } }); if (!r.count) throw new AppError("Clip not found.", 404, "not_found"); }
/** Takes a clip out of the library. The file itself stays in the Media library. */
export async function removeClip(userId: string, id: string) { const r = await prisma.footageClip.deleteMany({ where: { id, brand: { ownerId: userId } } }); if (!r.count) throw new AppError("Clip not found.", 404, "not_found"); await audit({ actorUserId: userId, action: "footage.removed", targetType: "footage_clip", targetId: id }); }

// ---------------------------------------------------------------------------------------------
// Choosing a clip for each filmed beat
// ---------------------------------------------------------------------------------------------

export interface BeatWant { index: number; visual: string; clip?: string; seconds: number }
export interface Placed { clipId: string; mediaId: string; start: number; why: string; credit: string | null; generated: boolean; wide: boolean }
export interface Missing { index: number; visual: string; tried: string[] }
const MIN_MATCH = 0.4;

export async function placeFootage(userId: string, brandId: string, wants: BeatWant[], mode: FootageMode): Promise<{ placed: Record<string, Placed>; missing: Missing[] }> {
  const lib = await prisma.footageClip.findMany({ where: { brandId, ...(mode === "local" ? { source: "upload" } : mode === "stock" ? { source: { not: "generated" } } : {}) } });
  const used = new Map<string, number>(), placed: Record<string, Placed> = {}, missing: Missing[] = [];
  const stock = mode === "stock" || mode === "hybrid" ? (await stockStatus()).filter((s) => s.ready).map((s) => s.id) : [];
  const put = (w: BeatWant, c: FootageClip, why: string) => {
    const n = used.get(c.id) ?? 0, room = Math.max(0, (c.seconds ?? 0) - w.seconds);
    used.set(c.id, n + 1); // the same clip again starts at another moment
    placed[w.index] = { clipId: c.id, mediaId: c.mediaId, start: Math.round(Math.min(room, n ? room * ((n * 0.45) % 1) + 0.01 : Math.min(room, 0.3)) * 100) / 100, why, credit: c.creditRequired ? `${c.author ?? "Unknown"} (${c.licence})` : null, generated: c.source === "generated", wide: (c.width ?? 0) > (c.height ?? 0) };
  };
  for (const w of wants) {
    const tried: string[] = [], named = w.clip ? lib.find((c) => c.id === w.clip) : undefined;
    if (named) { put(w, named, "chosen by the script writer from what it shows"); continue; }
    const best = lib.map((c) => ({ c, s: matchScore(w.visual, c.shows) - (used.get(c.id) ?? 0) * 0.3 })).sort((a, b) => b.s - a.s)[0];
    tried.push(`your library (${lib.length} clips)`);
    if (best && best.s >= MIN_MATCH) { put(w, best.c, `matches ${Math.round(best.s * 100)}% of “${w.visual}”`); continue; }
    let done = false;
    for (const id of stock) {
      try {
        const r = rankStock(w.visual, await searchStock(id, w.visual), w.seconds).filter((x) => x.score >= MIN_MATCH)[0];
        if (!r) { tried.push(`${STOCK[id].label}: nothing fitting`); continue; }
        const c = await storeStock(userId, brandId, r, w.visual); lib.push(c); put(w, c, `${STOCK[id].label} result for “${w.visual}”`); done = true; break;
      } catch (e) { tried.push(`${STOCK[id].label}: ${(e as Error).message}`); }
    }
    if (!done) missing.push({ index: w.index, visual: w.visual, tried });
  }
  return { placed, missing };
}
