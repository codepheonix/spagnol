/** Local workers, references, discovery and the publishing rehearsal. YouTube is a stand-in: this proves our handling, not Google's service. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.AUTH_SECRET ??= randomBytes(32).toString("base64");
process.env.STORAGE_DRIVER = "local";
process.env.STORAGE_LOCAL_DIR ??= mkdtempSync(path.join(tmpdir(), "igerald-creative-store-"));

const { prisma } = await import("@sm/db");
const c = await import("./creative.js");
const v = await import("./viral.js");
const studio = await import("./studio.js");
const { BEATS } = await import("./beats.js");
const { createMediaFromBytes } = await import("./media.js");
const { publishTargetJob } = await import("./posts.js");

let dbOk = false;
try { await prisma.$queryRaw`SELECT 1`; dbOk = true; } catch { dbOk = false; }
const run = Date.now().toString(36);

const PLAN = { variants: [{ angle: "domanda", title: "Prova", voice: "if_sara", mood: "tension", bpm: 96, keywords: ["clienti"], beats: [{ beat: "hook_search", say: "Quanti clienti stai perdendo?", emphasis: ["perdendo"] }, { beat: "slow_site", say: "Il sito è lento.", labels: ["Dov'è il numero?"] }, { beat: "transform_phone", say: "Ora è veloce." }, { beat: "end_card", say: "Scrivici.", line: "Parliamone", button: "Scrivici" }], captionInstagram: "Ciao", captionTiktok: "Ciao", hashtags: ["#web design", "PMI"] }] };

describe("footage plans", () => {
  it("accepts beats the engine can film and refuses anything else", () => {
    const p = studio.parseFootagePlan("```json\n" + JSON.stringify(PLAN) + "\n```", 3);
    expect(p.variants[0]!.beats.map((b) => b.beat)).toEqual(["hook_search", "slow_site", "transform_phone", "end_card"]);
    expect(p.variants[0]!.hashtags).toEqual(["#webdesign", "#PMI"]);
    const bad = structuredClone(PLAN); bad.variants[0]!.beats[1]!.beat = "explosion";
    expect(() => studio.parseFootagePlan(JSON.stringify(bad), 3)).toThrow(/usable scene plan/);
    const noEnd = structuredClone(PLAN); noEnd.variants[0]!.beats.pop();
    expect(() => studio.parseFootagePlan(JSON.stringify(noEnd), 3)).toThrow(/end_card/);
  });
  it("names exactly the scenes the engine has", () => {
    const src = readFileSync(path.resolve(import.meta.dirname, "../../creative/src/presets.mjs"), "utf8");
    const block = src.slice(src.indexOf("export const PRESETS"), src.indexOf("const MATCH"));
    expect([...block.matchAll(/\b([a-z]+(?:_[a-z]+)*): (?:v\d\[|site\(|clip\(|kin\(|\{ type|\{ \.\.\.(?:clip|kin)\()/g)].map((m) => m[1]).concat([...(/export const TECH_BEATS = \[([^\]]+)\]/.exec(src)?.[1] ?? "").matchAll(/"([a-z_]+)"/g)].map((m) => m[1]!)).sort()).toEqual(Object.keys(BEATS).sort());   // the technical scenes are listed once, in TECH_BEATS
  });
  it("reads a natural request into a search", () => {
    expect(studio.parseDiscoveryRequest('{"query":"rifare sito web","regions":["IT","US"],"period":"7d","count":"20","pick":3,"language":"it"}')).toEqual({ query: "rifare sito web", regions: ["IT", "US"], period: "7d", count: 20, pick: 3, language: "it" });
    expect(() => studio.parseDiscoveryRequest("no")).toThrow(/understood/);
  });
});

describe("references", () => {
  it("recognises the platforms' own links and nothing else", () => {
    expect(v.parseVideoUrl("https://www.youtube.com/shorts/abcDEF12345?feature=share")).toMatchObject({ platform: "youtube", externalId: "abcDEF12345", url: "https://www.youtube.com/shorts/abcDEF12345" });
    expect(v.parseVideoUrl("https://youtu.be/abcDEF12345")).toMatchObject({ platform: "youtube", externalId: "abcDEF12345" });
    expect(v.parseVideoUrl("https://www.tiktok.com/@x/video/7312345678901234567?lang=it")).toMatchObject({ platform: "tiktok", externalId: "7312345678901234567", url: "https://www.tiktok.com/@x/video/7312345678901234567" });
    expect(v.parseVideoUrl("https://www.instagram.com/reel/Cabc_12-x/?igsh=1")).toMatchObject({ platform: "instagram", url: "https://www.instagram.com/reel/Cabc_12-x/" });
    for (const bad of ["https://youtube.com.evil.example/shorts/abcDEF12345", "http://127.0.0.1/video", "javascript:alert(1)", "ciao"]) expect(() => v.parseVideoUrl(bad)).toThrow();
  });
  it("scores only the owner's figures, and says when it cannot", () => {
    const m = { views: 50_000, likes: 4_000, comments: 300, publishedAt: new Date(Date.now() - 5 * 86_400_000).toISOString() };
    const s = v.scoreOf(m, "entered by you");
    expect(s.value).toBeGreaterThan(50); expect(s.confidence).toBe("medium"); expect(s.parts.reach).toBeNull();
    expect(v.scoreOf(m, "YouTube Data API")).toMatchObject({ value: null, confidence: "none" });
    expect(v.scoreOf({ views: 12, likes: 5 }, "entered by you").value).toBeNull();
    expect(v.scoreOf({ likes: 5 }, "entered by you").value).toBeNull();
    expect(v.scoreOf(null, null).value).toBeNull();
  });
});

describe.skipIf(!dbOk)("workers, analysis and rehearsal", () => {
  let owner = "", other = "", brandId = "", accountId = "", token = "", otherToken = "";
  const video = Buffer.concat([Buffer.from("00000018667479706d703432000000006d70343269736f6d", "hex"), randomBytes(2000)]);
  const auth = (t: string) => c.authenticateWorker(`Bearer ${t}`);
  const CLAIM = { kinds: ["render", "analyse"] as Array<"render" | "analyse"> };
  beforeAll(async () => {
    owner = (await prisma.user.create({ data: { email: `cr-${run}@test.local`, passwordHash: "x" } })).id;
    other = (await prisma.user.create({ data: { email: `cr2-${run}@test.local`, passwordHash: "x" } })).id;
    brandId = (await prisma.brand.create({ data: { ownerId: owner, name: "Creative test", slug: `cr-${run}` } })).id;
    accountId = (await prisma.socialAccount.create({ data: { brandId, provider: "telegram", externalAccountId: `-100${Date.now()}`, displayName: "Test channel", status: "connected" } })).id;
    token = (await c.createWorker(owner, "Test PC")).token;
    otherToken = (await c.createWorker(other, "Other PC")).token;
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => { await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } }); await prisma.$disconnect(); });
  const project = (storyboard = JSON.stringify(PLAN)) => studio.createVideoProject(owner, { brandId, prompt: "Prova @variants:1", storyboard, engine: "footage", mode: "local", discover: false });
  const drain = () => prisma.creativeJob.updateMany({ where: { status: { in: ["queued", "running"] }, ownerId: owner }, data: { status: "cancelled" } }).then(() => prisma.videoProject.updateMany({ where: { brandId }, data: { status: "ready" } }));

  it("keeps only the token's hash and refuses wrong or revoked tokens", async () => {
    const w = await auth(token);
    expect(JSON.stringify(w)).not.toContain(token);
    await expect(c.authenticateWorker(null)).rejects.toThrow(/not authorised/);
    await expect(auth("igw_wrong")).rejects.toThrow(/not authorised/);
    const t = await c.createWorker(owner, "Old PC");
    await expect(c.updateWorker(other, t.id, "revoke")).rejects.toThrow(/not found/i);
    await c.updateWorker(owner, t.id, "revoke");
    await expect(auth(t.token)).rejects.toThrow(/not authorised/);
  });

  it("films by default, on the owner's computer only: claim, progress, upload, check, approval", async () => {
    const p = await project();
    expect(await prisma.job.count({ where: { brandId, type: "studio_render" } })).toBe(0);
    const w = await auth(token), o = await auth(otherToken);
    expect((await c.claimCreativeJob(o, CLAIM)).job).toBeNull();
    const { job } = await c.claimCreativeJob(w, { ...CLAIM, stats: { cpu: 10, memTotalGb: 128 } });
    expect(job).toMatchObject({ kind: "render" });
    expect((await c.claimCreativeJob(w, CLAIM)).job).toBeNull();
    expect(await c.reportProgress(w, job!.id, { progress: 40, stage: "scene 2" })).toEqual({ stop: false });
    await expect(c.completeCreativeJob(o, job!.id, {})).rejects.toThrow(/no longer yours/);
    const up = await c.startWorkerUpload(w, job!.id, { filename: "v.mp4", mimeType: "video/mp4", sizeBytes: video.length });
    expect(up.uploadUrl).toBeNull();
    await expect(c.putWorkerUpload(o, job!.id, up.mediaId, video)).rejects.toThrow(/no longer yours/);
    await c.putWorkerUpload(w, job!.id, up.mediaId, video);
    const report = { probe: { video: { width: 1080, height: 1920 }, duration: 30.1, loudnessLufs: -14.2 }, narration: { worstLetterErrorRate: 0.06 }, qc: { resolution: true, hasAudio: true, lengthOk: true, loudnessOk: true, narrationOk: true } };
    expect(await c.completeCreativeJob(w, job!.id, { videoMediaId: up.mediaId, ms: 1000, report })).toEqual({ status: "awaiting_approval" });
    const row = await prisma.videoVariant.findFirstOrThrow({ where: { projectId: p.id } });
    expect(row).toMatchObject({ hook: "Quanti clienti stai perdendo?", cta: "Scrivici", mediaId: up.mediaId });
    expect((await prisma.videoProject.findUniqueOrThrow({ where: { id: p.id } })).status).toBe("ready");
  });

  it("does not offer a video whose checks failed", async () => {
    const p = await project(); const w = await auth(token);
    const { job } = await c.claimCreativeJob(w, CLAIM);
    const up = await c.startWorkerUpload(w, job!.id, { filename: "v.mp4", mimeType: "video/mp4", sizeBytes: video.length });
    await c.putWorkerUpload(w, job!.id, up.mediaId, video);
    await c.completeCreativeJob(w, job!.id, { videoMediaId: up.mediaId, report: { qc: { resolution: true, hasAudio: true, lengthOk: true, loudnessOk: true, narrationOk: false } } });
    expect(await prisma.videoVariant.findFirstOrThrow({ where: { projectId: p.id } })).toMatchObject({ status: "failed", error: expect.stringMatching(/^Quality check failed: narration \(/) });
  });

  it("pauses, cancels, retries, and recovers work from a computer that went silent", async () => {
    await drain(); const p = await project(); const w = await auth(token);
    await c.updateWorker(owner, w.id, "pause");
    expect(await c.claimCreativeJob(await auth(token), CLAIM)).toEqual({ paused: true, job: null });
    await c.updateWorker(owner, w.id, "resume");
    const w2 = await auth(token); const { job } = await c.claimCreativeJob(w2, CLAIM);
    await prisma.creativeJob.update({ where: { id: job!.id }, data: { heartbeatAt: new Date(Date.now() - 10 * 60_000) } });
    const again = await c.claimCreativeJob(w2, CLAIM); // lost job is re-queued, then claimed again
    expect(again.job!.id).toBe(job!.id);
    await expect(c.actOnCreativeJob(other, job!.id, "cancel")).rejects.toThrow(/not found/i);
    await c.actOnCreativeJob(owner, job!.id, "cancel");
    expect(await c.reportProgress(w2, job!.id, { progress: 50, stage: "x" })).toEqual({ stop: true });
    expect((await prisma.videoVariant.findFirstOrThrow({ where: { projectId: p.id } })).status).toBe("cancelled");
    await c.actOnCreativeJob(owner, job!.id, "retry");
    for (let i = 0; i < 3; i++) { const j = (await c.claimCreativeJob(w2, CLAIM)).job!; expect(await c.failCreativeJob(w2, j.id, "boom", false)).toEqual({ retry: i < 2 }); }
    expect(await prisma.videoVariant.findFirstOrThrow({ where: { projectId: p.id } })).toMatchObject({ status: "failed", error: "boom" });
  });

  it("analyses only files the owner may use, and passes on structure without a word of the original", async () => {
    await drain(); vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ title: "Titolo originale", author_name: "Autore" }), { status: 200, headers: { "content-type": "application/json" } })));
    const link = await v.addReference(owner, { brandId, url: "https://www.tiktok.com/@x/video/7312345678901234567", rights: "reference_only" });
    expect(link).toMatchObject({ title: "Titolo originale", author: "Autore", metrics: null });
    await expect(v.analyseReference(owner, link.id)).rejects.toThrow(/file you own/);
    expect(v.addReferenceSchema.safeParse({ brandId, mediaId: "m" }).success).toBe(false);
    const m = await createMediaFromBytes({ brandId, filename: "mine.mp4", mimeType: "video/mp4", bytes: video });
    const ref = await v.addReference(owner, { brandId, mediaId: m.id, rights: "owned", title: "Il mio video" });
    await expect(v.analyseReference(other, ref.id)).rejects.toThrow(/not found/i);
    await v.analyseReference(owner, ref.id);
    await expect(v.analyseReference(owner, ref.id)).rejects.toThrow(/already/);
    const w = await auth(token); const { job } = await c.claimCreativeJob(w, CLAIM);
    expect((await c.workerInput(w, job!.id)).bytes.equals(video)).toBe(true);
    await c.completeCreativeJob(w, job!.id, { analysis: { observed: { hook: { spoken: "PAROLE SEGRETE" } }, hypotheses: [], structure: { seconds: 22.4, shots: 9, hookSeconds: 2.1, wordsPerMinute: 150, tempoBpm: 100, hookIsQuestion: true, narrated: true } } });
    const s = await v.structureBrief(owner, ref.id);
    expect(s.seconds).toBe(22); expect(s.text).toContain("9 shots"); expect(s.text).not.toContain("SEGRETE"); expect(s.text).not.toContain("Il mio video");
  });

  it("shows YouTube's figures untouched, in its order, and drops them after 30 days", async () => {
    const { getSecretSetting, setSecretSetting } = await import("./settings.js"); const before = await getSecretSetting("viral.youtubeKey"); await setSecretSetting("viral.youtubeKey", "test-key");
    try {
      const calls: string[] = [];
      vi.stubGlobal("fetch", vi.fn(async (u: string | URL, o?: RequestInit) => {
        calls.push(String(u)); expect(String(u)).not.toContain("test-key"); expect((o?.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
        const item = (id: string, stats: object) => ({ id, snippet: { title: `About rifare sito`, channelTitle: "C", publishedAt: "2026-12-18T10:00:00Z" }, contentDetails: { duration: "PT1M5S" }, statistics: stats });
        const body = String(u).includes("/search?") ? { items: [{ id: { videoId: "bbbbbb" } }, { id: { videoId: "aaaaaa" } }] } : { items: [item("aaaaaa", { viewCount: "10" }), item("bbbbbb", { viewCount: "99", likeCount: "3" })] };
        return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
      }));
      const r = await v.discoverYoutube(owner, { brandId, query: "rifare sito", region: "IT", period: "7d", length: "short", limit: 20 });
      expect(r.videos.map((x) => [x.externalId, x.views, x.likes, x.seconds])).toEqual([["bbbbbb", 99, 3, 65], ["aaaaaa", 10, null, 65]]);
      expect(calls[0]).toMatch(/order=viewCount/); expect(calls[0]).toMatch(/publishedAfter=/);
      const saved = await v.saveFoundVideo(owner, brandId, "aaaaaa");
      expect((await v.listReferences(owner, brandId)).find((x) => x.id === saved.id)!.score.value).toBeNull();
      await prisma.videoReference.update({ where: { id: saved.id }, data: { metricsAt: new Date(Date.now() - 31 * 86_400_000) } });
      expect(await v.purgeStaleYoutubeFigures()).toBeGreaterThanOrEqual(1);
      expect((await prisma.videoReference.findUniqueOrThrow({ where: { id: saved.id } })).metrics).toBeNull();
    } finally { await setSecretSetting("viral.youtubeKey", before); }
  });

  it("rehearses a publication without ever sending it", async () => {
    const row = await prisma.videoVariant.findFirstOrThrow({ where: { brandId, status: "awaiting_approval" } });
    const net = vi.fn(async () => { throw new Error("a rehearsal must not call a network"); }); vi.stubGlobal("fetch", net);
    const done = await studio.approveVariant(owner, row.id, { accountIds: [accountId], scheduledAt: new Date(Date.now() + 3_600_000).toISOString(), timezone: "Europe/Rome", tiktokPrivacy: "PUBLIC_TO_EVERYONE", dryRun: true });
    expect(done).toMatchObject({ status: "scheduled", dryRun: true });
    const target = await prisma.postTarget.findFirstOrThrow({ where: { postId: done.postIds[0]! } });
    const r = await publishTargetJob(target.id) as { dryRun: boolean };
    expect(r.dryRun).toBe(true);
    const after = await prisma.postTarget.findUniqueOrThrow({ where: { id: target.id } });
    expect(after.status).toBe("canceled"); expect(after.remotePostId).toBeNull(); expect(after.lastError).toMatch(/Nothing was sent/);
    expect(await prisma.publishAttempt.count({ where: { postTargetId: target.id } })).toBe(0);
    expect(await publishTargetJob(target.id)).toEqual({ skipped: "canceled" });
    expect(net).not.toHaveBeenCalled();
  });
});
