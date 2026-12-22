/** AI Video Studio with a stand-in AI: prompt tags, plan reading, real template renders checked with FFprobe-style checks, approval → scheduled posts. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.AUTH_SECRET ??= randomBytes(32).toString("base64");
process.env.STORAGE_DRIVER = "local";
process.env.STORAGE_LOCAL_DIR ??= mkdtempSync(path.join(tmpdir(), "igerald-studio-store-"));

const { prisma } = await import("@sm/db");
const studio = await import("./studio.js");
const { buildAss, timeline } = await import("./video-template.js");
const { getSecretSetting, getSetting, setSecretSetting, setSetting } = await import("./settings.js");

let dbOk = false;
try { await prisma.$queryRaw`SELECT 1`; dbOk = true; } catch { dbOk = false; }
const run = Date.now().toString(36);

const PLAN = {
  variants: [
    { angle: "domanda", hook: "Il tuo sito sta perdendo clienti?", script: "…", scenes: [{ title: "È lento", subtitle: "Una pagina lenta fa andare via i visitatori prima ancora di vederla.", seconds: 2 }, { title: "Non è mobile", subtitle: "Dal telefono pulsanti minuscoli e testi illeggibili.", seconds: 2 }], cta: "Analisi gratuita del sito", ctaSub: "Scrivici oggi", captionInstagram: "Il tuo sito lavora per te?", captionTiktok: "Quale errore fai?", hashtags: ["#webdesign", "sitiweb", "#PMI"] },
    { angle: "errore", hook: "Tre errori che costano clienti", script: "…", scenes: [{ title: "Lentezza", subtitle: "Ogni secondo in più conta.", seconds: 2 }], cta: "Parliamone", captionInstagram: "x", captionTiktok: "y", hashtags: ["#web"] },
    { angle: "storia", hook: "", scenes: [] }, // unusable: no hook, no scenes
  ],
  bestTimes: [{ platform: "instagram", weekday: 2, time: "18:30", why: "suggerimento" }, { platform: "tiktok", weekday: 9, time: "25:00" }],
};

describe("prompt tags and plan", () => {
  it("reads @tags and keeps the rest as the brief", () => {
    const p = studio.parsePrompt("Crea un video @brand:igerald @platform:instagram @platform:tiktok @language:italian @duration:30s @format:9:16 @style:cinematic @variants:3 sui siti lenti");
    expect(p.text).toBe("Crea un video sui siti lenti");
    expect(p.options).toMatchObject({ language: "it", durationSec: 30, format: "9:16", variants: 3, style: "cinematic", platforms: ["instagram", "tiktok"] });
    expect(studio.parsePrompt("x @variants:99 @duration:2s @format:7:3").options).toMatchObject({ variants: 5, durationSec: 30, format: "9:16" });
    expect(studio.parsePrompt("hello @language:english").options.language).toBe("en");
  });
  it("keeps usable variants, fixes hashtags, drops bad times and refuses an answer with no plan", () => {
    const plan = studio.parseStudioPlan("Ecco il piano:\n```json\n" + JSON.stringify(PLAN) + "\n```", 3);
    expect(plan.variants.map((v) => v.hook)).toEqual(["Il tuo sito sta perdendo clienti?", "Tre errori che costano clienti"]);
    expect(plan.variants[0]!.hashtags).toEqual(["#webdesign", "#sitiweb", "#PMI"]);
    expect(plan.bestTimes).toHaveLength(1);
    expect(() => studio.parseStudioPlan("Non posso aiutarti.", 3)).toThrow(/usable video plan/);
  });
  it("lays out the timeline and keeps text inside ASS (no injected override tags)", () => {
    const spec = { format: "9:16" as const, durationSec: 30, brandName: "iGerald", website: "igerald.it", hook: "Ciao {\\b1}mondo", scenes: [{ title: "Uno", subtitles: ["a b c"], seconds: 7 }, { title: "Due", subtitles: ["d"], seconds: 7 }], cta: "Scrivici", theme: 1 };
    const tl = timeline(spec);
    expect(tl.hook[0]).toBe(0);
    expect(tl.cta[1]).toBe(30);
    expect(tl.scenes[0]![0]).toBeCloseTo(tl.hook[1]);
    expect(tl.scenes[1]![1]).toBeCloseTo(tl.cta[0]);
    const ass = buildAss(spec);
    expect(ass).toContain("PlayResX: 1080");
    expect(ass).toContain("Ciao (∖b1)mondo");
    expect(ass).not.toContain("{\\b1}");
  });
});

describe.skipIf(!dbOk)("studio: prompt → videos → approval → scheduled", () => {
  let userId = "";
  let other = "";
  let brandId = "";
  let accountId = "";
  const saved: Record<string, unknown> = {};
  beforeAll(async () => {
    for (const k of ["ai.provider", "ai.model", "ai.baseUrl"]) saved[k] = await getSetting(k);
    saved["ai.apiKey"] = await getSecretSetting("ai.apiKey");
    await setSecretSetting("ai.apiKey", "sk-ant-test");
    await setSetting("ai.provider", "anthropic");
    await setSetting("ai.model", "claude-test");
    userId = (await prisma.user.create({ data: { email: `studio-${run}@example.com`, passwordHash: "x" } })).id;
    other = (await prisma.user.create({ data: { email: `studio-other-${run}@example.com`, passwordHash: "x" } })).id;
    brandId = (await prisma.brand.create({ data: { ownerId: userId, name: "iGerald", slug: `studio-${run}`, websiteUrl: "https://igerald.it", timezone: "Europe/Rome" } })).id;
    accountId = (await prisma.socialAccount.create({ data: { brandId, provider: "telegram", externalAccountId: "-100123", displayName: "Test channel", status: "connected" } })).id;
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => {
    await prisma.job.deleteMany({ where: { brandId } });
    await prisma.user.deleteMany({ where: { id: { in: [userId, other] } } });
    for (const k of ["ai.provider", "ai.model", "ai.baseUrl"]) saved[k] === null || saved[k] === undefined ? await prisma.systemSetting.deleteMany({ where: { key: k } }) : await setSetting(k, saved[k] as string);
    await setSecretSetting("ai.apiKey", (saved["ai.apiKey"] as string) ?? null);
  });

  it("plans with the AI, renders real 1080×1920 videos that pass the checks, and waits for approval", async () => {
    const prompts: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      prompts.push(body.messages[0].content);
      return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(PLAN) }], stop_reason: "end_turn" }));
    }));
    await expect(studio.createVideoProject(other, { engine: "template", mode: "local", discover: false, brandId, prompt: "Tre motivi per cui il tuo sito perde clienti" })).rejects.toThrow(/not found/i);
    const project = await studio.createVideoProject(userId, { engine: "template", mode: "local", discover: false, brandId, prompt: "Tre motivi per cui il tuo sito perde clienti @duration:8s @variants:3 @language:italian" });
    await studio.studioPlanJob(project.id);
    expect(prompts[0]).toContain("Tre motivi per cui il tuo sito perde clienti");
    expect(prompts[0]).toContain("8 seconds");
    const variants = await prisma.videoVariant.findMany({ where: { projectId: project.id }, orderBy: { index: "asc" } });
    expect(variants.map((v) => v.status)).toEqual(["queued", "queued"]); // the unusable third was left out
    for (const v of variants) await studio.studioRenderJob(v.id);
    const done = await prisma.videoVariant.findMany({ where: { projectId: project.id }, orderBy: { index: "asc" } });
    for (const v of done) {
      expect(v.status).toBe("awaiting_approval");
      const qc = v.qc as { ok: boolean; checks: Array<{ name: string; ok: boolean }> };
      expect(qc.ok).toBe(true);
      expect(qc.checks.map((c) => c.name)).toEqual(["plays", "size", "length", "video stream", "audio stream", "text"]);
      const media = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: v.mediaId! } });
      expect(media).toMatchObject({ mimeType: "video/mp4", status: "ready", width: 1080, height: 1920 });
      expect(v.thumbnailMediaId).toBeTruthy();
    }
    expect(done[0]!.theme).not.toBe(done[1]!.theme);
    expect((await prisma.videoProject.findUniqueOrThrow({ where: { id: project.id } })).status).toBe("ready");
  }, 240_000);

  it("approving schedules one post per account with the video; a second approval is refused", async () => {
    const v = await prisma.videoVariant.findFirstOrThrow({ where: { brandId, status: "awaiting_approval" }, orderBy: { index: "asc" } });
    const when = new Date(Date.now() + 2 * 3600_000).toISOString();
    await expect(studio.approveVariant(other, v.id, { accountIds: [accountId], scheduledAt: when, timezone: "Europe/Rome", tiktokPrivacy: "PUBLIC_TO_EVERYONE", dryRun: false })).rejects.toThrow(/not found/i);
    const approved = await studio.approveVariant(userId, v.id, { accountIds: [accountId], scheduledAt: when, timezone: "Europe/Rome", tiktokPrivacy: "PUBLIC_TO_EVERYONE", dryRun: false });
    expect(approved.status).toBe("scheduled");
    expect(approved.postIds).toHaveLength(1);
    const post = await prisma.post.findUniqueOrThrow({ where: { id: approved.postIds[0]! }, include: { media: true, targets: true } });
    expect(post.status).toBe("scheduled");
    expect(post.media.map((m) => m.mediaId)).toEqual([v.mediaId]);
    expect(post.body).toContain("Il tuo sito lavora per te?");
    expect(post.body).toContain("#webdesign");
    const job = await prisma.job.findFirstOrThrow({ where: { dedupeKey: `publish:${post.targets[0]!.id}` } });
    expect(job.runAt.toISOString()).toBe(when);
    await expect(studio.approveVariant(userId, v.id, { accountIds: [accountId], scheduledAt: when, timezone: "Europe/Rome", tiktokPrivacy: "PUBLIC_TO_EVERYONE", dryRun: false })).rejects.toThrow(/already scheduled/);
    expect(await prisma.post.count({ where: { campaignTag: `studio:${v.projectId}` } })).toBe(1);
  });

  it("a pasted storyboard skips the AI and goes straight to rendering", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const project = await studio.createVideoProject(userId, { engine: "template", mode: "local", discover: false, brandId, prompt: "Storyboard demo @variants:2", storyboard: JSON.stringify(PLAN) });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await prisma.videoProject.findUniqueOrThrow({ where: { id: project.id } })).status).toBe("rendering");
    expect(await prisma.videoVariant.count({ where: { projectId: project.id } })).toBe(2);
    expect(await prisma.job.count({ where: { type: "studio_render", brandId, status: "queued" } })).toBeGreaterThanOrEqual(2);
    await expect(studio.createVideoProject(userId, { engine: "template", mode: "local", discover: false, brandId, prompt: "Bad storyboard", storyboard: "not json" })).rejects.toThrow(/usable video plan/);
  });

  it("reject and re-render are free and keep the history", async () => {
    const v = await prisma.videoVariant.findFirstOrThrow({ where: { brandId, status: "awaiting_approval" } });
    expect((await studio.rejectVariant(userId, v.id)).status).toBe("rejected");
    const again = await studio.rerenderVariant(userId, v.id);
    expect(again.status).toBe("queued");
    expect(again.theme).toBe((v.theme + 1) % 3);
  });
});
