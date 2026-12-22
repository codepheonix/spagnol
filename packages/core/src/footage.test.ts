/**
 * Footage library, the choice of a clip for each filmed scene, the film-first writing shape, stock
 * rules and the money rules of AI video. The outside services are stand-ins here: this proves our
 * handling, not theirs.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.AUTH_SECRET ??= randomBytes(32).toString("base64");
process.env.STORAGE_DRIVER = "local";
process.env.STORAGE_LOCAL_DIR ??= mkdtempSync(path.join(tmpdir(), "igerald-footage-store-"));

const { prisma } = await import("@sm/db");
const studio = await import("./studio.js");
const stock = await import("./stock.js");
const footage = await import("./footage.js");
const gen = await import("./generators.js");
const c = await import("./creative.js");
const { setSetting, setSecretSetting } = await import("./settings.js");

let dbOk = false;
try { await prisma.$queryRaw`SELECT 1`; dbOk = true; } catch { dbOk = false; }
const run = Date.now().toString(36);

const PARTS = { variants: [{ angle: "a", title: "t", voice: "im_nicola", mood: "uplift", hook: { beat: "hook_footage", say: "Il tuo sito lavora per te?", visual: "website on a laptop", clip: "c1" }, middle: [{ beat: "footage_laptop", say: "Ecco una pagina **chiara**.", visual: "service page scrolling" }, { beat: "chat", say: "Risponde da solo.", chat: ["Ciao", "Buongiorno"] }, { beat: "my_site_phone", say: "Anche da telefono." }], end: { say: "Scrivici oggi.", line: "Analisi gratuita", button: "Richiedila" }, keywords: ["sito", "clienti", "telefono"], captionInstagram: "x", captionTiktok: "y", hashtags: ["#siti", "#pmi", "#web", "#italia"] }] };

describe("writing for footage", () => {
  it("turns the local model's opening, middle and closing card into beats, and strips formatting marks", () => {
    const p = studio.parseFootagePlan(JSON.stringify(PARTS), 1).variants[0]!;
    expect(p.beats.map((b) => b.beat)).toEqual(["hook_footage", "footage_laptop", "chat", "my_site_phone", "end_card"]);
    expect(p.beats[1]!.say).toBe("Ecco una pagina chiara.");
    expect(p.beats[4]).toMatchObject({ line: "Analisi gratuita", button: "Richiedila" });
    const messy = structuredClone(PARTS); messy.variants[0]!.hashtags = ["#siti #pmi, #web", "#siti", "#" + "x".repeat(40), "#ok_1"];
    expect(studio.parseFootagePlan(JSON.stringify(messy), 1).variants[0]!.hashtags).toEqual(["#siti", "#pmi", "#web", "#ok_1"]); // one tag each, no repeats, no runaway

  });
  it("sends back a script that promises a time, a price or a number of customers", () => {
    for (const say of ["In 24 ore il tuo sito è nuovo.", "Aumenta le vendite del 30%.", "Da 99 euro al mese.", "Porta 10 clienti in più."]) {
      const bad = structuredClone(PARTS); bad.variants[0]!.middle[0]!.say = say;
      expect(() => studio.parseFootagePlan(JSON.stringify(bad), 1), say).toThrow(/promise/);
    }
    const blank = structuredClone(PARTS); blank.variants[0]!.middle[0]!.say = "Cerca un ristorante a [città] e non ti trova.";
    expect(() => studio.parseFootagePlan(JSON.stringify(blank), 1)).toThrow(/placeholder/);
    const fine = structuredClone(PARTS); fine.variants[0]!.middle[0]!.say = "Tre motivi, spiegati in 30 secondi.";
    expect(studio.parseFootagePlan(JSON.stringify(fine), 1).variants).toHaveLength(1);
  });
  it("holds a local model to problem first, then a solution made of real pictures, from the clips that exist", () => {
    type Beat = { properties: { beat: { enum: string[] }; clip?: { enum: string[] } }; required: string[] };
    type List = { items: { anyOf: Beat[] }; minItems: number; maxItems: number };
    const v = (studio.footageJsonSchema(1, { footage: true, hasWebsite: true, seconds: 30, clipIds: ["c1", "c2"], only: true }) as { properties: { variants: { items: { required: string[]; properties: { hook: { anyOf: Beat[] }; problem: List; solution: List; middle?: unknown } } } } }).properties.variants.items;
    const names = (l: List) => l.items.anyOf.flatMap((x) => x.properties.beat.enum), p = v.properties;
    expect(p.hook.anyOf[0]!.properties.beat.enum).toEqual(["hook_footage"]);
    expect(p.hook.anyOf[0]!.properties.clip!.enum).toEqual(["c1", "c2"]); expect(p.hook.anyOf[0]!.required).toContain("clip");
    expect(p.hook.anyOf[1]!.properties.beat.enum).toContain("hook_search");
    expect([p.problem.minItems, p.problem.maxItems, p.solution.minItems, p.solution.maxItems]).toEqual([2, 2, 3, 3]);
    expect(names(p.solution)).toEqual(["footage", "footage_phone", "footage_laptop", "my_site_tour", "my_site_phone"]); // real pictures only
    expect(names(p.problem)).toContain("slow_site"); expect(names(p.problem)).not.toContain("hook_search"); expect(names(p.problem)).not.toContain("end_card");
    expect(p.middle).toBeUndefined(); expect(v.required).toEqual(expect.arrayContaining(["problem", "solution"]));
    const split = { variants: [{ ...PARTS.variants[0], middle: undefined, problem: [{ beat: "slow_site", say: "Il sito è lento." }], solution: [{ beat: "my_site_tour", say: "Ecco il nostro lavoro." }] }] };
    expect(studio.parseFootagePlan(JSON.stringify(split), 1).variants[0]!.beats.map((b) => b.beat)).toEqual(["hook_footage", "slow_site", "my_site_tour", "end_card"]);
    const none = (studio.footageJsonSchema(1, { footage: false, hasWebsite: false }) as { properties: { variants: { items: { properties: { hook: Beat; middle: unknown; problem?: unknown } } } } }).properties.variants.items.properties;
    expect(none.hook.properties.beat.enum).not.toContain("hook_footage"); expect(none.middle).toBeDefined(); expect(none.problem).toBeUndefined();
  });
});

describe("stock rules", () => {
  it("accepts only licences that allow commercial use and changes without share-alike", () => {
    for (const ok of ["CC0", "Public domain", "CC BY 4.0", "CC BY 2.0"]) expect(stock.commonsLicenceOk(ok), ok).toBe(true);
    for (const no of ["CC BY-SA 4.0", "CC BY-NC 2.0", "CC BY-ND 4.0", "GFDL", "", "All rights reserved"]) expect(stock.commonsLicenceOk(no), no).toBe(false);
  });
  it("matches a clip to what the scene must show by its words", () => {
    expect(stock.matchScore("hands typing on a laptop", "Close-up of hands typing on laptop keyboard")).toBe(1);
    expect(stock.matchScore("hands typing on a laptop", "A dog running on the beach")).toBe(0);
    expect(stock.matchScore("", "anything")).toBe(0);
  });
  it("prices AI video only from an exact price for that size", () => {
    expect(gen.openrouterPerSecond({ duration_seconds_without_audio_720p: "0.03", duration_seconds_with_audio_720p: "0.05" }, "720p")).toBe(0.03);
    expect(gen.openrouterPerSecond({ duration_seconds_1080p: "0.2" }, "720p")).toBeNull();
    expect(gen.openrouterPerSecond({ duration_seconds: "0.12" }, "720p")).toBe(0.12);
    expect(gen.openrouterPerSecond({ duration_seconds: "0.12" }, "4k")).toBeNull();
    expect(gen.openrouterPerSecond({ video_tokens: "0.0000007" }, "720p")).toBeNull();
  });
});

describe.skipIf(!dbOk)("library, placement and paid clips", () => {
  let owner = "", other = "", brandId = "", otherBrand = "";
  const video = Buffer.concat([Buffer.from("00000018667479706d703432000000006d70343269736f6d", "hex"), randomBytes(2000)]);
  const clip = async (shows: string, extra: object = {}) => { const m = await prisma.mediaAsset.create({ data: { brandId, originalName: "c.mp4", mimeType: "video/mp4", sizeBytes: 10, storageKey: `k-${randomBytes(6).toString("hex")}`, status: "ready", checksum: randomBytes(8).toString("hex") } }); return prisma.footageClip.create({ data: { brandId, mediaId: m.id, source: "upload", licence: "Owned by the workspace", shows, seconds: 8, width: 1280, height: 720, createdById: owner, ...extra } }); };
  beforeAll(async () => {
    owner = (await prisma.user.create({ data: { email: `fo-${run}@test.local`, passwordHash: "x" } })).id;
    other = (await prisma.user.create({ data: { email: `fo2-${run}@test.local`, passwordHash: "x" } })).id;
    brandId = (await prisma.brand.create({ data: { ownerId: owner, name: "Footage test", slug: `fo-${run}` } })).id;
    otherBrand = (await prisma.brand.create({ data: { ownerId: other, name: "Other", slug: `fo2-${run}` } })).id;
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => { await prisma.videoGeneration.deleteMany({ where: { brandId } }); await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } }); await prisma.systemSetting.deleteMany({ where: { key: { in: ["gen.enabled", "gen.monthlyLimitUsd", "gen.runway.key", "stock.commonsOn"] } } }); await prisma.$disconnect(); });

  it("uses the clip the writer named, else the best match, and never fills a scene with something unrelated", async () => {
    const a = await clip("screen recording of our websites service page scrolling on a computer"), b = await clip("tiler laying bathroom tiles by hand, close", { creditRequired: true, author: "Ada", licence: "CC BY 4.0", source: "commons", externalId: "1" });
    const fetched = vi.fn(); vi.stubGlobal("fetch", fetched);
    const r = await footage.placeFootage(owner, brandId, [{ index: 0, visual: "anything at all", clip: a.id, seconds: 3 }, { index: 2, visual: "hands laying bathroom tiles", seconds: 3 }, { index: 4, visual: "chef cooking pasta in a kitchen", seconds: 3 }], "hybrid");
    expect(r.placed[0]).toMatchObject({ clipId: a.id, wide: true, credit: null });
    expect(r.placed[2]).toMatchObject({ clipId: b.id, credit: "Ada (CC BY 4.0)" });
    expect(r.missing).toEqual([expect.objectContaining({ index: 4, visual: "chef cooking pasta in a kitchen" })]);
    expect(fetched).not.toHaveBeenCalled(); // no stock library is on, so nothing outside was asked
    // "On my computer" uses the owner's uploads only.
    expect((await footage.placeFootage(owner, brandId, [{ index: 0, visual: "hands laying bathroom tiles", seconds: 3 }], "local")).missing).toHaveLength(1);
  });
  it("holds the video back as 'needs footage', says what is missing, and films once the clip is there", async () => {
    const board = JSON.stringify({ variants: [{ ...PARTS.variants[0], hook: { beat: "hook_footage", say: "Guarda qui.", visual: "barista pouring latte art" }, middle: [{ beat: "chat", say: "Risponde.", chat: ["Ciao", "Salve"] }] }] });
    const p = await studio.createVideoProject(owner, { brandId, prompt: "Prova @variants:1", storyboard: board, engine: "footage", mode: "local", discover: false });
    const v = await prisma.videoVariant.findFirstOrThrow({ where: { projectId: p.id } });
    expect(v.status).toBe("needs_footage"); expect(v.error).toMatch(/barista pouring latte art/);
    expect(await prisma.creativeJob.count({ where: { variantId: v.id } })).toBe(0);
    await expect(studio.resumeVariant(other, v.id)).rejects.toThrow();
    const added = await clip("barista pouring latte art into a cup");
    expect((await studio.resumeVariant(owner, v.id)).missing).toEqual([]);
    const job = await prisma.creativeJob.findFirstOrThrow({ where: { variantId: v.id } });
    expect((job.payload as { footage: Record<string, { mediaId: string }> }).footage["0"]!.mediaId).toBe(added.mediaId);
    // The worker may fetch that clip for that job, and no other file.
    const w = await c.authenticateWorker(`Bearer ${(await c.createWorker(owner, "PC")).token}`);
    const claimed = await c.claimCreativeJob(w, { kinds: ["render"] });
    expect(claimed.job?.id).toBe(job.id);
    const stray = await prisma.mediaAsset.create({ data: { brandId, originalName: "private.mp4", mimeType: "video/mp4", sizeBytes: 10, storageKey: `k-${randomBytes(6).toString("hex")}`, status: "ready", checksum: "z" } });
    await expect(c.workerFootage(w, job.id, stray.id)).rejects.toThrow();
    await prisma.creativeJob.updateMany({ where: { ownerId: owner }, data: { status: "cancelled" } }); await prisma.videoProject.updateMany({ where: { brandId }, data: { status: "ready" } });
  });
  it("adds an upload only with a stated right to use it, in the owner's own workspace", async () => {
    const m = await prisma.mediaAsset.create({ data: { brandId, originalName: "mine.mp4", mimeType: "video/mp4", sizeBytes: video.length, storageKey: `k-${randomBytes(6).toString("hex")}`, status: "ready", checksum: "y" } });
    expect(footage.addClipSchema.safeParse({ brandId, mediaId: m.id, shows: "a shop front", rights: "licensed" }).success).toBe(false);
    expect(footage.addClipSchema.safeParse({ brandId, mediaId: m.id, shows: "a shop front" }).success).toBe(false);
    await expect(footage.addUploadedClip(other, footage.addClipSchema.parse({ brandId, mediaId: m.id, shows: "a shop front", rights: "mine" }))).rejects.toThrow();
    await expect(footage.listClips(other, brandId)).rejects.toThrow();
    expect(await footage.listClips(other, otherBrand)).toEqual([]);
  });
  it("keeps Wikimedia Commons off until the owner turns it on", async () => {
    const fetched = vi.fn(); vi.stubGlobal("fetch", fetched);
    expect((await stock.stockStatus()).find((s) => s.id === "commons")!.ready).toBe(false);
    await expect(stock.searchStock("commons", "office")).rejects.toThrow(/not turned on/);
    expect(fetched).not.toHaveBeenCalled();
    await expect(stock.setStockOn(owner, "pexels", true)).rejects.toThrow(/key/);
  });
  it("buys nothing while a provider is off or the limit is $0, and only at the price that was shown", async () => {
    const sent = vi.fn(async () => new Response(JSON.stringify({ id: "task_1" }), { status: 200, headers: { "content-type": "application/json" } })); vi.stubGlobal("fetch", sent);
    const ask = { brandId, provider: "runway", model: "gen4.5", prompt: "a calm shop interior, morning light", seconds: 5, aspectRatio: "9:16" as const, resolution: "720p" };
    await expect(gen.estimateGeneration(owner, ask)).rejects.toThrow(/key/);
    await setSecretSetting("gen.runway.key", "test-key-not-real");
    await expect(gen.estimateGeneration(owner, ask)).rejects.toThrow(/switched off/);
    await setSetting("gen.enabled", { runway: true }); await setSetting("gen.monthlyLimitUsd", 0);
    await expect(gen.estimateGeneration(other, ask)).rejects.toThrow(/not found/i);
    const g = await gen.estimateGeneration(owner, ask);
    expect(g).toMatchObject({ status: "estimated", estimateUsd: 0.6 });
    await expect(gen.approveGeneration(owner, g.id, 0.6)).rejects.toThrow(/\$0/);
    await setSetting("gen.monthlyLimitUsd", 1);
    await expect(gen.approveGeneration(owner, g.id, 0.5)).rejects.toThrow(/\$0\.60/);
    await expect(gen.approveGeneration(other, g.id, 0.6)).rejects.toThrow();
    expect(sent).not.toHaveBeenCalled(); // so far nothing has left the app
    expect((await gen.approveGeneration(owner, g.id, 0.6)).status).toBe("approved");
    await expect(gen.approveGeneration(owner, g.id, 0.6)).rejects.toThrow(/already/);
    const g2 = await gen.estimateGeneration(owner, ask);
    await expect(gen.approveGeneration(owner, g2.id, 0.6)).rejects.toThrow(/monthly limit/); // 0.60 + 0.60 > 1.00
    // An interrupted send is never repeated: it could be charged twice.
    await prisma.videoGeneration.update({ where: { id: g.id }, data: { status: "submitting" } });
    await expect(gen.generationRunJob(g.id)).rejects.toThrow();
    expect((await prisma.videoGeneration.findUniqueOrThrow({ where: { id: g.id } })).status).toBe("uncertain");
    expect(sent).not.toHaveBeenCalled();
  });
});
