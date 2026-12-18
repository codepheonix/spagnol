/**
 * BrightBean adapter and client against a stand-in MCP server (stubbed fetch). This proves our
 * request shapes and our handling of the documented answers — not BrightBean's acceptance.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAdapter, listDescriptors } from "./registry";
import type { AccountContext, MediaRef, TargetPost } from "./contract";
import { BrightBeanMcp, brightBeanAuthorizeUrl, classifyToolError, discoverBrightBean, exchangeBrightBeanCode, pkcePair, refreshBrightBeanToken, registerBrightBeanClient } from "./brightbean/client";
import { createHash } from "node:crypto";

type Call = { url: string; method: string; headers: Record<string, string>; body: any; raw: unknown };
let calls: Call[] = [];
let tools: Record<string, (args: any) => { body?: unknown; isError?: string; httpStatus?: number }> = {};
let other: Record<string, (c: Call) => { status?: number; body?: unknown; headers?: Record<string, string> }> = {};

const MCP = "https://api-platform.brightbean.xyz/api/v1/mcp";
beforeEach(() => {
  calls = [];
  tools = {};
  other = {};
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const headers = (init.headers ?? {}) as Record<string, string>;
      let body: any = init.body;
      if (typeof body === "string") {
        try {
          body = JSON.parse(body);
        } catch {
          body = Object.fromEntries(new URLSearchParams(body));
        }
      }
      const c: Call = { url: String(url), method: init.method ?? "GET", headers, body, raw: init.body };
      calls.push(c);
      if (c.url === MCP) {
        if (body.method !== "tools/call") return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { tools: [] } }));
        const h = tools[body.params.name];
        if (!h) return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { isError: true, content: [{ type: "text", text: `There's no tool called ${body.params.name} here.` }] } }));
        const r = h(body.params.arguments);
        if (r.httpStatus) return new Response(JSON.stringify({ error: "x" }), { status: r.httpStatus, headers: { "retry-after": "7" } });
        if (r.isError) return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { isError: true, content: [{ type: "text", text: r.isError }] } }));
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text: "Done." }, { type: "text", text: JSON.stringify(r.body) }] } }));
      }
      const hit = Object.entries(other).find(([k]) => c.url.startsWith(k));
      const r = hit ? hit[1](c) : { status: 404, body: { error: "not_found" } };
      return new Response(r.body === undefined ? "" : typeof r.body === "string" ? r.body : JSON.stringify(r.body), { status: r.status ?? 200, headers: r.headers });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const CH = "6f1c0000-0000-4000-8000-000000000001";
const ctx = (provider: AccountContext["provider"] = "linkedin"): AccountContext => ({ accountId: "acc1", brandId: "b1", provider, backend: "brightbean", externalAccountId: CH, metadata: {}, credentials: {}, gateway: { apiKey: "bearer-token", baseUrl: MCP, accountId: CH } });
const video = (size = 10): MediaRef => ({ id: "m1", filename: "clip.mp4", mimeType: "video/mp4", sizeBytes: size, read: async () => Buffer.alloc(size, 7), durationMs: 15000, width: 1080, height: 1920 });
const target = (p: Partial<TargetPost> = {}): TargetPost => ({ postId: "p", targetId: "t", body: "Hello from iGerald", media: [], overrides: {}, ...p });
const post = (status: string, extra: Record<string, unknown> = {}) => ({ id: "post-1", status, channels: [{ accountId: CH, platform: "linkedin", status, url: status === "published" ? "https://www.linkedin.com/feed/update/urn:li:share:1" : null, error: status === "failed" ? "Token expired on LinkedIn" : null, publishedAt: null, ...extra }] });

describe("BrightBean in the provider router", () => {
  it("offers BrightBean for the nine networks it publishes to, and not for X or Telegram", () => {
    expect(listDescriptors().filter((d) => d.backend === "brightbean").map((d) => d.id).sort()).toEqual(["bluesky", "facebook", "googlebusiness", "instagram", "linkedin", "pinterest", "threads", "tiktok", "youtube"]);
    expect(() => getAdapter("x", "brightbean")).toThrow();
    expect(() => getAdapter("telegram", "brightbean")).toThrow();
  });
  it("never advertises comments, DMs, deletion or provider-side scheduling through BrightBean", () => {
    const caps = getAdapter("instagram", "brightbean").descriptor.capabilities;
    for (const c of ["read_comments", "reply_comment", "read_dm", "send_dm", "delete_post", "schedule_remote"] as const) expect(caps[c]).toBe("unsupported");
  });
});

describe("MCP client", () => {
  it("sends the bearer, both Accept types and its own User-Agent, and parses the JSON item", async () => {
    tools.social_list_accounts = () => ({ body: { data: [{ id: CH, platform: "linkedin", handle: "igerald", status: "connected", needsReconnect: false, capabilities: {} }] } });
    const list = await new BrightBeanMcp("tok").listAccounts();
    expect(list[0]!.handle).toBe("igerald");
    const c = calls[0]!;
    expect(c.headers.authorization).toBe("Bearer tok");
    expect(c.headers.accept).toBe("application/json, text/event-stream");
    expect(c.headers["user-agent"]).toMatch(/iGerald/);
    expect(c.body).toMatchObject({ jsonrpc: "2.0", method: "tools/call", params: { name: "social_list_accounts", arguments: {} } });
  });
  it("refuses the tools BrightBean charges for, without calling them", async () => {
    await expect(new BrightBeanMcp("tok").tool("social_generate_images", {})).rejects.toMatchObject({ options: { category: "unsupported" } });
    expect(calls).toHaveLength(0);
  });
  it("classifies refusals: ended connection, missing permission, rate limit, HTTP 401 and 429", async () => {
    expect(classifyToolError("This connection has ended. Connect BrightBean again.").options.category).toBe("auth_expired");
    expect(classifyToolError('This connection can\'t do that: it doesn\'t have "Publish and schedule".').options.category).toBe("permission");
    expect(classifyToolError("Too many requests. Try again in 30 seconds.").options).toMatchObject({ category: "rate_limited", retryAfterSeconds: 30 });
    tools.social_get_post = () => ({ httpStatus: 401 });
    await expect(new BrightBeanMcp("tok").tool("social_get_post", { postId: "x" })).rejects.toMatchObject({ options: { category: "auth_expired" } });
    tools.social_get_post = () => ({ httpStatus: 429 });
    await expect(new BrightBeanMcp("tok").tool("social_get_post", { postId: "x" })).rejects.toMatchObject({ options: { category: "rate_limited", retryAfterSeconds: 7 } });
  });
  it("uploads media in parts straight to storage (no Authorization on presigned URLs) and finalizes with every ETag", async () => {
    tools.social_request_media_upload = (a) => ({ body: { mediaAssetId: "asset-1", uploadId: "up-1", partSize: 4, partCount: 3, urls: [{ partNumber: 1, url: "https://store.example/p1" }, { partNumber: 2, url: "https://store.example/p2" }], _args: a } });
    tools.social_sign_upload_parts = (a) => ({ body: { urls: [{ partNumber: 3, url: "https://store.example/p3" }], _args: a } });
    tools.social_finalize_media_upload = () => ({ body: { id: "asset-1" } });
    other["https://store.example/"] = (c) => ({ status: 200, headers: { etag: `"${c.url.slice(-2)}"` } });
    const id = await new BrightBeanMcp("tok").uploadMedia({ bytes: Buffer.alloc(10, 1), mimeType: "video/mp4", idempotencyKey: "k:m0", durationSec: 15 });
    expect(id).toBe("asset-1");
    const puts = calls.filter((c) => c.method === "PUT");
    expect(puts.map((p) => (p.raw as Uint8Array).length)).toEqual([4, 4, 2]);
    expect(puts.every((p) => !p.headers.authorization)).toBe(true);
    const fin = calls.find((c) => c.body?.params?.name === "social_finalize_media_upload")!;
    expect(fin.body.params.arguments).toMatchObject({ uploadId: "up-1", parts: [{ partNumber: 1, etag: '"p1"' }, { partNumber: 2, etag: '"p2"' }, { partNumber: 3, etag: '"p3"' }], durationSec: 15 });
    const start = calls.find((c) => c.body?.params?.name === "social_request_media_upload")!;
    expect(start.body.params.arguments).toMatchObject({ mediaType: "video", sizeBytes: 10, idempotencyKey: "k:m0" });
  });
});

describe("publishing", () => {
  it("creates a draft then publishes now, each with an idempotency key derived from ours", async () => {
    tools.social_create_draft = () => ({ body: { post: post("draft"), routed: "draft" } });
    tools.social_publish_now = () => ({ body: { post: post("published"), routed: "enacted" } });
    const r = await getAdapter("linkedin", "brightbean").publish(ctx(), target({ link: "https://igerald.it" }), "attempt-9");
    expect(r).toMatchObject({ status: "published", remotePostId: "post-1", remoteUrl: expect.stringContaining("linkedin.com") });
    const create = calls.find((c) => c.body?.params?.name === "social_create_draft")!.body.params.arguments;
    expect(create).toEqual({ accounts: [CH], caption: "Hello from iGerald\n\nhttps://igerald.it", idempotencyKey: "attempt-9:c" });
    expect(calls.find((c) => c.body?.params?.name === "social_publish_now")!.body.params.arguments).toEqual({ postId: "post-1", idempotencyKey: "attempt-9:p" });
  });
  it("reports a post waiting in BrightBean Review as processing, never as published", async () => {
    tools.social_create_draft = () => ({ body: { post: post("draft"), routed: "draft" } });
    tools.social_publish_now = () => ({ body: { post: { ...post("draft"), status: "pending_approval" }, routed: "pending_approval" } });
    const r = await getAdapter("linkedin", "brightbean").publish(ctx(), target(), "k");
    expect(r.status).toBe("processing");
    expect(r.raw).toMatchObject({ routed: "pending_approval" });
  });
  it("turns a channel failure into an error and keeps reading statuses truthfully", async () => {
    tools.social_create_draft = () => ({ body: { post: post("draft"), routed: "draft" } });
    tools.social_publish_now = () => ({ body: { post: post("failed"), routed: "enacted" } });
    await expect(getAdapter("linkedin", "brightbean").publish(ctx(), target(), "k")).rejects.toThrow(/Token expired/);
    const a = getAdapter("linkedin", "brightbean");
    tools.social_get_post = () => ({ body: post("publishing") });
    expect((await a.getPublishStatus!(ctx(), "post-1")).status).toBe("processing");
    tools.social_get_post = () => ({ body: post("published") });
    expect(await a.getPublishStatus!(ctx(), "post-1")).toMatchObject({ status: "published", remoteUrl: expect.stringContaining("linkedin") });
    tools.social_get_post = () => ({ body: { ...post("draft"), status: "rejected" } });
    expect(await a.getPublishStatus!(ctx(), "post-1")).toMatchObject({ status: "failed", errorCategory: "rejected" });
  });
  it("TikTok: reads creator info first, refuses a privacy level TikTok does not offer, sends options per channel", async () => {
    tools.social_get_tiktok_creator_info = () => ({ body: { canPost: true, privacyLevelOptions: ["SELF_ONLY", "PUBLIC_TO_EVERYONE"] } });
    tools.social_request_media_upload = () => ({ body: { mediaAssetId: "v1", uploadId: "u", partSize: 64, partCount: 1, urls: [{ partNumber: 1, url: "https://store.example/a1" }] } });
    tools.social_finalize_media_upload = () => ({ body: {} });
    other["https://store.example/"] = () => ({ headers: { etag: '"e"' } });
    tools.social_create_draft = () => ({ body: { post: post("draft"), routed: "draft" } });
    tools.social_publish_now = () => ({ body: { post: post("publishing"), routed: "enacted" } });
    const a = getAdapter("tiktok", "brightbean");
    await expect(a.publish(ctx("tiktok"), target({ media: [video()], overrides: { tiktok: { privacyLevel: "FOLLOWER_OF_CREATOR" } } }), "k1")).rejects.toThrow(/does not offer/);
    const r = await a.publish(ctx("tiktok"), target({ media: [video()], overrides: { tiktok: { privacyLevel: "SELF_ONLY" } } }), "k2");
    expect(r.status).toBe("processing");
    const create = calls.filter((c) => c.body?.params?.name === "social_create_draft").at(-1)!.body.params.arguments;
    expect(create.perAccount[CH].options.tiktok).toMatchObject({ privacyLevel: "SELF_ONLY", aiGenerated: true });
    expect(create.mediaAssetIds).toEqual(["v1"]);
  });
  it("validates each network's rules before anything is sent", async () => {
    const issues = async (p: AccountContext["provider"], t: TargetPost) => (await getAdapter(p, "brightbean").validatePost(ctx(p), t)).issues.map((i) => i.code);
    expect(await issues("instagram", target())).toContain("media_required");
    expect(await issues("tiktok", target())).toEqual(expect.arrayContaining(["media_required", "tiktok_privacy"]));
    const photo: MediaRef = { id: "i", filename: "a.jpg", mimeType: "image/jpeg", sizeBytes: 5, read: async () => Buffer.alloc(5) };
    expect(await issues("tiktok", target({ media: [photo, photo], overrides: { tiktok: { privacyLevel: "SELF_ONLY" } } }))).toEqual([]);
    expect(await issues("tiktok", target({ media: [photo, video()], overrides: { tiktok: { privacyLevel: "SELF_ONLY" } } }))).toContain("tiktok_mix");
    // A channel's own limits (imported from BrightBean) win over the defaults.
    const tight = { ...ctx(), metadata: { brightbean: { capabilities: { charLimit: 10, mediaRequired: null } } } };
    expect((await getAdapter("linkedin", "brightbean").validatePost(tight, target())).issues.map((i) => i.code)).toContain("too_long");
    expect(await issues("youtube", target({ media: [video()] }))).toContain("title_required");
    expect(await issues("linkedin", target({ body: "x".repeat(3001) }))).toContain("too_long");
    expect(await issues("linkedin", target())).toEqual([]);
  });
  it("finds an earlier send of the same post after an interruption, so it is not sent twice", async () => {
    tools.social_list_posts = (a) => ({ body: { data: [{ ...post("published"), caption: "Hello from iGerald\n\nhttps://igerald.it" }], _a: a } });
    const r = await getAdapter("linkedin", "brightbean").findRecentPost!(ctx(), target(), new Date("2026-12-18T10:00:00Z"));
    expect(r).toMatchObject({ remotePostId: "post-1" });
    expect(calls[0]!.body.params.arguments).toMatchObject({ accountId: CH, updatedSince: "2026-12-18T10:00:00.000Z" });
  });
  it("analytics: returns only the metrics BrightBean reported, with their source (a missing metric is never 0)", async () => {
    tools.social_get_analytics = () => ({ body: { data: [{ capturedAt: "2026-12-18T09:00:00Z", windowDays: 30, metrics: { impressions: 120, followers: 8 } }] } });
    const m = await getAdapter("instagram", "brightbean").fetchMetrics!(ctx("instagram"), { from: new Date(), to: new Date() });
    expect(m.map((x) => [x.metric, x.value, x.source])).toEqual([["impressions", 120, "brightbean"], ["followers", 8, "brightbean"]]);
  });
});

describe("OAuth (discovery, registration, PKCE)", () => {
  const meta = { issuer: "https://api-platform.brightbean.xyz", authorization_endpoint: "https://api-platform.brightbean.xyz/oauth/authorize/", token_endpoint: "https://api-platform.brightbean.xyz/oauth/token/", registration_endpoint: "https://api-platform.brightbean.xyz/oauth/register", code_challenge_methods_supported: ["S256"] };
  it("reads discovery and refuses endpoints on another host or without S256", async () => {
    other["https://api-platform.brightbean.xyz/.well-known/oauth-authorization-server"] = () => ({ body: meta });
    expect((await discoverBrightBean()).token_endpoint).toBe(meta.token_endpoint);
    other["https://api-platform.brightbean.xyz/.well-known/oauth-authorization-server"] = () => ({ body: { ...meta, token_endpoint: "https://evil.example/token" } });
    await expect(discoverBrightBean()).rejects.toThrow(/Unexpected/);
    other["https://api-platform.brightbean.xyz/.well-known/oauth-authorization-server"] = () => ({ body: { ...meta, code_challenge_methods_supported: ["plain"] } });
    await expect(discoverBrightBean()).rejects.toThrow(/S256/);
  });
  it("registers as a public client for one exact https callback, then builds a PKCE S256 authorize URL", async () => {
    other["https://api-platform.brightbean.xyz/oauth/register"] = (c) => ({ status: 201, body: { client_id: "cid", _b: c.body } });
    const reg = await registerBrightBeanClient(meta, "https://igerald.example/api/brightbean/callback");
    expect(reg).toEqual({ clientId: "cid", clientSecret: null });
    expect(calls[0]!.body).toMatchObject({ redirect_uris: ["https://igerald.example/api/brightbean/callback"], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"] });
    const { verifier, challenge } = pkcePair();
    expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
    const u = new URL(brightBeanAuthorizeUrl(meta, { clientId: "cid", redirectUri: "https://igerald.example/api/brightbean/callback", state: "S", codeChallenge: challenge }));
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ response_type: "code", client_id: "cid", state: "S", code_challenge: challenge, code_challenge_method: "S256", resource: MCP });
  });
  it("exchanges the code with the verifier; refresh rotates; a dead refresh token is auth_expired", async () => {
    other["https://api-platform.brightbean.xyz/oauth/token/"] = (c) => (c.body.grant_type === "refresh_token" && c.body.refresh_token === "dead" ? { status: 400, body: { error: "invalid_grant" } } : { body: { access_token: "A2", refresh_token: "R2", expires_in: 3600, _b: c.body } });
    const t = await exchangeBrightBeanCode(meta, { clientId: "cid", clientSecret: null }, { code: "C", redirectUri: "https://x/cb", codeVerifier: "V" });
    expect(t.accessToken).toBe("A2");
    expect(calls[0]!.body).toMatchObject({ grant_type: "authorization_code", code: "C", code_verifier: "V", client_id: "cid", resource: MCP });
    expect((await refreshBrightBeanToken(meta, { clientId: "cid", clientSecret: null }, "R1")).refreshToken).toBe("R2");
    await expect(refreshBrightBeanToken(meta, { clientId: "cid", clientSecret: null }, "dead")).rejects.toMatchObject({ options: { category: "auth_expired" } });
  });
});
