/** Video for ideas with a stand-in OpenRouter: prices, the confirmed start, submit → poll → store → join, and the no-double-charge rule. Not proof that OpenRouter accepts these requests. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.AUTH_SECRET ??= randomBytes(32).toString("base64");
process.env.STORAGE_DRIVER = "local";
process.env.STORAGE_LOCAL_DIR ??= mkdtempSync(path.join(tmpdir(), "igerald-video-store-"));

const { prisma } = await import("@sm/db");
const video = await import("./video.js");
const { setSecretSetting, getSecretSetting } = await import("./settings.js");

let dbOk = false;
try { await prisma.$queryRaw`SELECT 1`; dbOk = true; } catch { dbOk = false; }
const run = Date.now().toString(36);

const MODELS = {
  data: [
    { id: "test/clipper", name: "Clipper", supported_durations: [4, 6, 8], supported_resolutions: ["720p", "1080p"], supported_aspect_ratios: ["16:9", "9:16"], generate_audio: true, pricing_skus: { duration_seconds_with_audio: "0.40", duration_seconds_without_audio: "0.20" }, supported_tasks: ["generate"] },
    { id: "test/wide-only", name: "Wide", supported_durations: [5], supported_aspect_ratios: ["16:9"], pricing_skus: { duration_seconds_without_audio: "0.1" } },
    { id: "test/upscaler", name: "Up", supported_tasks: ["upscale"], pricing_skus: {} },
  ],
};

function clip(seconds: number, size: string): Buffer {
  const ff = createRequire(import.meta.url)("ffmpeg-static") as string;
  const dir = mkdtempSync(path.join(tmpdir(), "igerald-clip-"));
  const out = path.join(dir, "c.mp4");
  execFileSync(ff, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", `testsrc=size=${size}:rate=24:duration=${seconds}`, "-c:v", "libx264", "-pix_fmt", "yuv420p", out]);
  return readFileSync(out);
}

describe("video plan and price", () => {
  it("lists generating models with per-second prices and leaves upscalers out", () => {
    const m = video.parseVideoModels(MODELS);
    expect(m.map((x) => x.id)).toEqual(["test/clipper", "test/wide-only"]);
    expect(m[0]!.pricePerSecond).toEqual({ withAudio: 0.4, withoutAudio: 0.2 });
  });
  it("picks the closest supported length per scene and prices the total", () => {
    const [clipper, wide] = video.parseVideoModels(MODELS);
    const idea = { title: "T", hook: "H", script: "S", scenes: [{ seconds: 3, visual: "a" }, { seconds: 7, visual: "b" }, { seconds: 30, visual: "c" }] };
    const p = video.planVideo(idea, clipper!, { audio: true });
    expect(p.clips.map((c) => c.seconds)).toEqual([4, 6, 8]); // 7 → 6 (tie goes to the cheaper), 30 → 8
    expect(p.totalSeconds).toBe(18);
    expect(p.estimateUsd).toBe(7.2);
    expect(p.aspectRatio).toBe("9:16");
    expect(video.planVideo(idea, clipper!, { audio: false }).estimateUsd).toBe(3.6);
    expect(() => video.planVideo(idea, wide!, { audio: false })).toThrow(/vertical/);
  });
  it("never sends the key along a redirect away from OpenRouter", async () => {
    const seen: Array<{ url: string; auth: string | null }> = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL, init?: RequestInit) => {
      const h = new Headers(init?.headers);
      seen.push({ url: String(url), auth: h.get("authorization") });
      if (String(url).startsWith("https://openrouter.ai/")) return new Response(null, { status: 302, headers: { location: "https://storage.example.net/signed/abc" } });
      return new Response(new Uint8Array([1, 2, 3]));
    }));
    const b = await video.downloadClip("https://openrouter.ai/api/v1/videos/j1/content?index=0", "sk-or-secret");
    expect(b.length).toBe(3);
    expect(seen[0]!.auth).toBe("Bearer sk-or-secret");
    expect(seen[1]).toEqual({ url: "https://storage.example.net/signed/abc", auth: null });
    vi.unstubAllGlobals();
  });
});

describe.skipIf(!dbOk)("making a video", () => {
  let userId = "";
  let other = "";
  let brandId = "";
  let ideaId = "";
  let savedKey: string | null = null;
  beforeAll(async () => {
    savedKey = await getSecretSetting("video.openrouterKey");
    await setSecretSetting("video.openrouterKey", "sk-or-video-test");
    video.resetVideoModelCache();
    userId = (await prisma.user.create({ data: { email: `video-${run}@example.com`, passwordHash: "x" } })).id;
    other = (await prisma.user.create({ data: { email: `video-other-${run}@example.com`, passwordHash: "x" } })).id;
    brandId = (await prisma.brand.create({ data: { ownerId: userId, name: "Video WS", slug: `video-${run}`, timezone: "Europe/Rome" } })).id;
    ideaId = (await prisma.contentIdea.create({ data: { brandId, title: "Rig diaries", hook: "POV", scenes: [{ seconds: 4, visual: "robot wakes up", voiceover: "Hi" }, { seconds: 6, visual: "logo card" }] } })).id;
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => {
    await prisma.job.deleteMany({ where: { brandId } });
    await prisma.user.deleteMany({ where: { id: { in: [userId, other] } } });
    await setSecretSetting("video.openrouterKey", savedKey);
  });

  function standIn(opts: { failSecond?: boolean } = {}) {
    const posts: Array<Record<string, unknown>> = [];
    const clips = [clip(4, "720x1280"), clip(6, "1080x1920")];
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer sk-or-video-test");
      if (u.endsWith("/api/v1/videos/models")) return new Response(JSON.stringify(MODELS));
      if (u.endsWith("/api/v1/videos") && init?.method === "POST") {
        posts.push(JSON.parse(String(init.body)));
        const id = `job${posts.length}`;
        return new Response(JSON.stringify({ id, polling_url: `https://openrouter.ai/api/v1/videos/${id}`, status: "pending" }), { status: 202 });
      }
      const m = /\/api\/v1\/videos\/(job\d)(\/content)?/.exec(u);
      if (m && m[2]) return new Response(new Uint8Array(clips[Number(m[1]!.slice(3)) - 1]!));
      if (m) {
        const n = Number(m[1]!.slice(3));
        if (opts.failSecond && n === 2) return new Response(JSON.stringify({ id: m[1], status: "failed", error: "content policy" }));
        return new Response(JSON.stringify({ id: m[1], status: "completed", unsigned_urls: [`https://openrouter.ai/api/v1/videos/${m[1]}/content?index=0`], usage: { cost: n === 1 ? 1.6 : 2.4 } }));
      }
      return new Response("not found", { status: 404 });
    }));
    return posts;
  }

  it("refuses another owner, and refuses when the confirmed price is not the real price", async () => {
    standIn();
    await expect(video.estimateVideo(other, ideaId, { model: "test/clipper", audio: true })).rejects.toThrow(/not found/i);
    const plan = await video.estimateVideo(userId, ideaId, { model: "test/clipper", audio: true });
    expect(plan.estimateUsd).toBe(4); // (4 + 6) s × $0.40
    await expect(video.startVideo(userId, ideaId, { model: "test/clipper", audio: true, confirmedUsd: 1 })).rejects.toThrow(/price changed/);
    expect(await prisma.videoRender.count({ where: { ideaId } })).toBe(0);
  });

  it("submits each scene once, keeps the clips with their cost, joins them and attaches the video to the idea", async () => {
    const posts = standIn();
    const render = await video.startVideo(userId, ideaId, { model: "test/clipper", audio: true, confirmedUsd: 4 });
    await expect(video.startVideo(userId, ideaId, { model: "test/clipper", audio: true, confirmedUsd: 4 })).rejects.toThrow(/already being made/);
    await video.videoSubmitJob(render.id);
    expect(posts).toHaveLength(2);
    expect(posts[0]).toMatchObject({ model: "test/clipper", duration: 4, aspect_ratio: "9:16", resolution: "720p", generate_audio: true });
    expect(String(posts[0]!.prompt)).toContain("robot wakes up");
    // Running the submit job again sends nothing new.
    await video.videoSubmitJob(render.id);
    expect(posts).toHaveLength(2);
    await video.videoPollJob(render.id, 1);
    let r = await prisma.videoRender.findUniqueOrThrow({ where: { id: render.id } });
    expect(r.status).toBe("joining");
    expect(r.costUsd).toBe(4);
    await video.videoJoinJob(render.id);
    r = await prisma.videoRender.findUniqueOrThrow({ where: { id: render.id } });
    expect(r.status).toBe("done");
    const idea = await prisma.contentIdea.findUniqueOrThrow({ where: { id: ideaId } });
    expect(idea.mediaId).toBe(r.mediaId);
    const media = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: r.mediaId! } });
    expect(media).toMatchObject({ mimeType: "video/mp4", status: "ready", brandId });
    expect(await prisma.mediaAsset.count({ where: { brandId, originalName: { startsWith: `clip-${render.id}` } } })).toBe(2);
  });

  it("a clip whose sending was interrupted is not sent again (it may already be charged)", async () => {
    const posts = standIn();
    const idea2 = (await prisma.contentIdea.create({ data: { brandId, title: "Second", scenes: [{ seconds: 4, visual: "x" }, { seconds: 4, visual: "y" }] } })).id;
    const render = await video.startVideo(userId, idea2, { model: "test/clipper", audio: false, confirmedUsd: 1.6 });
    const clips = render.clips as Array<Record<string, unknown>>;
    clips[0]!.status = "submitting"; // as if the server stopped right after sending
    await prisma.videoRender.update({ where: { id: render.id }, data: { clips: clips as object[] } });
    await video.videoSubmitJob(render.id);
    expect(posts).toHaveLength(1); // only the second scene went out
    const r = await prisma.videoRender.findUniqueOrThrow({ where: { id: render.id } });
    expect((r.clips as Array<{ status: string }>).map((c) => c.status)).toEqual(["uncertain", "pending"]);
  });

  it("a failed scene is left out and said so; the rest still becomes the video", async () => {
    standIn({ failSecond: true });
    const idea3 = (await prisma.contentIdea.create({ data: { brandId, title: "Third", scenes: [{ seconds: 4, visual: "x" }, { seconds: 6, visual: "y" }] } })).id;
    const render = await video.startVideo(userId, idea3, { model: "test/clipper", audio: true, confirmedUsd: 4 });
    await video.videoSubmitJob(render.id);
    await video.videoPollJob(render.id, 1);
    await video.videoJoinJob(render.id);
    const r = await prisma.videoRender.findUniqueOrThrow({ where: { id: render.id } });
    expect(r.status).toBe("done");
    expect(r.error).toMatch(/1 scene/);
    expect((r.clips as Array<{ status: string; error?: string }>)[1]).toMatchObject({ status: "failed", error: expect.stringContaining("content policy") });
  });
});
