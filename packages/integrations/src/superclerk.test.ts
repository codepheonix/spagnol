/** Superclerk adapter against a stubbed transport: request shapes and refusals. Not proof that Superclerk accepts them. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAdapter, gatewaysFor, listDescriptors } from "./registry";
import { ProviderError, type AccountContext, type TargetPost } from "./contract";
import { platformSpecificData } from "./superclerk/adapter";

type Call = { method: string; url: string; headers: Record<string, string>; body: any };
let calls: Call[] = [];
let routes: Record<string, (c: Call) => { status?: number; body?: unknown }> = {};
beforeEach(() => {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
    const c: Call = { method: init.method ?? "GET", url: String(url), headers: (init.headers ?? {}) as Record<string, string>, body: typeof init.body === "string" ? JSON.parse(init.body) : init.body };
    calls.push(c);
    const key = `${c.method} ${new URL(c.url).pathname}`;
    const hit = Object.entries(routes).find(([k]) => key === k || (k.endsWith("*") && key.startsWith(k.slice(0, -1))));
    const r = hit ? hit[1](c) : { status: 404, body: { error: { code: "not_found", message: `no route ${key}` } } };
    return new Response(r.body === undefined ? "" : JSON.stringify(r.body), { status: r.status ?? 200 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

const ctx = (provider: "linkedin" | "instagram" | "tiktok" | "youtube" = "linkedin"): AccountContext => ({ accountId: "a1", brandId: "b1", provider, backend: "superclerk", externalAccountId: "urn:li:person:1", metadata: {}, credentials: {}, gateway: { apiKey: "sc_test", baseUrl: "https://api.superclerk.com", accountId: "00000000-0000-4000-8000-000000000001" } });
const target = (p: Partial<TargetPost> = {}): TargetPost => ({ postId: "p", targetId: "t", body: "Hello LinkedIn", media: [], overrides: {}, ...p });
const post = (status: string, extra: Record<string, unknown> = {}) => ({ id: "post_1", status, content: "x", scheduledFor: null, revision: 1, createdAt: Date.now(), platforms: [{ id: "pp", platform: "linkedin", accountId: "00000000-0000-4000-8000-000000000001", status, remoteID: status === "published" ? "urn:li:share:9" : null, url: status === "published" ? "https://www.linkedin.com/feed/update/urn:li:share:9" : null, error: status === "failed" ? "Token expired" : null, ...extra }] });

describe("Superclerk in the provider router", () => {
  it("is offered for the eight platforms Superclerk connects, before Zernio, and not for the others", () => {
    expect(gatewaysFor("linkedin")).toEqual(["superclerk", "zernio"]);
    expect(gatewaysFor("telegram")).toEqual(["zernio"]);
    expect(listDescriptors().filter((d) => d.backend === "superclerk").map((d) => d.id).sort()).toEqual(["facebook", "googlebusiness", "instagram", "linkedin", "threads", "tiktok", "x", "youtube"]);
    expect(() => getAdapter("telegram", "superclerk")).toThrow();
  });
});

describe("connecting", () => {
  it("finds the platform's app, creates a connect link tied to the sign-in state, with an idempotency key", async () => {
    routes = {
      "GET /v1/apps": () => ({ body: { apps: [{ id: "gmail", connectable: true }, { id: "linkedin", connectable: true }, { id: "instagram", connectable: true }] } }),
      "POST /v1/connect/links": (c) => ({ body: { id: "lnk_1", appID: c.body.appID, status: "pending", error: null, connection: null, externalReference: c.body.externalReference, url: "https://superclerk.com/connect/lnk_1" } }),
    };
    const extra: Record<string, string> = { apiKey: "sc_test" };
    const url = await getAdapter("linkedin", "superclerk").buildAuthorizationUrl!({ brandId: "b1", state: "STATE123", redirectUri: "https://app.example/api/oauth/linkedin/callback", extra });
    expect(url).toBe("https://superclerk.com/connect/lnk_1");
    expect(extra.__linkId).toBe("lnk_1");
    const link = calls.find((c) => c.method === "POST")!;
    expect(link.body).toEqual({ appID: "linkedin", returnURL: "https://app.example/api/oauth/linkedin/callback?state=STATE123", externalReference: "STATE123" });
    expect(link.headers["idempotency-key"]).toBe("connect:STATE123");
    expect(link.headers.authorization).toBe("Bearer sc_test");
  });

  it("on return reads the link from Superclerk: a different state, an unfinished link, or no account are refused", async () => {
    const a = getAdapter("linkedin", "superclerk");
    const back = (state: string) => a.exchangeAuthorizationCode!({ code: "", state, redirectUri: "", callbackParams: { __apiKey: "sc_test", __linkId: "lnk_1" } });
    routes = { "GET /v1/connect/links/*": () => ({ body: { id: "lnk_1", status: "succeeded", connection: { id: "itn_1" }, externalReference: "OTHER", error: null } }) };
    await expect(back("STATE123")).rejects.toThrow(/does not belong/);
    routes = { "GET /v1/connect/links/*": () => ({ body: { id: "lnk_1", status: "expired", connection: null, externalReference: "STATE123", error: null } }) };
    await expect(back("STATE123")).rejects.toThrow(/expired/);
    routes = {
      "GET /v1/connect/links/*": () => ({ body: { id: "lnk_1", status: "succeeded", connection: { id: "itn_1" }, externalReference: "STATE123", error: null } }),
      "GET /v1/social/accounts": () => ({ body: { accounts: [
        { id: "00000000-0000-4000-8000-000000000001", nativeId: "urn:li:person:1", connectionID: "itn_1", label: "Gerald", status: "active", platform: "linkedin" },
        { id: "00000000-0000-4000-8000-000000000002", nativeId: "ig1", connectionID: "itn_1", label: "other platform", status: "active", platform: "instagram" },
        { id: "00000000-0000-4000-8000-000000000003", nativeId: "urn:li:person:2", connectionID: "itn_9", label: "someone else's connection", status: "active", platform: "linkedin" },
      ] } }),
    };
    const r = await back("STATE123");
    expect(r.accounts).toEqual([expect.objectContaining({ externalAccountId: "urn:li:person:1", displayName: "Gerald", metadata: expect.objectContaining({ gatewayAccountId: "00000000-0000-4000-8000-000000000001" }) })]);
    expect(r.credentials).toEqual({}); // nothing secret is stored per account
  });
});

describe("publishing", () => {
  it("uploads media (reserve, PUT bytes, confirm) and asks Superclerk to publish now with the target's idempotency key", async () => {
    routes = {
      "POST /v1/social/media": (c) => ({ body: { asset: { id: "sma_1", status: "pending" }, upload: { method: "PUT", url: "https://upload.superclerk.example/sma_1", headers: { "content-type": c.body.contentType } } } }),
      "PUT /sma_1": () => ({ status: 200 }),
      "POST /v1/social/media/sma_1/confirm": () => ({ body: { id: "sma_1", status: "ready" } }),
      "POST /v1/social/posts": () => ({ body: post("published") }),
    };
    const media = [{ id: "m", filename: "clip.mp4", mimeType: "video/mp4", sizeBytes: 3, read: async () => Buffer.from([1, 2, 3]) }];
    const r = await getAdapter("linkedin", "superclerk").publish(ctx(), target({ media, link: "https://igerald.it" }), "idem-42");
    expect(r).toMatchObject({ status: "published", remotePostId: "post_1", remoteUrl: expect.stringContaining("linkedin.com") });
    const reserve = calls.find((c) => c.url.endsWith("/v1/social/media"))!;
    expect(reserve.body).toMatchObject({ filename: "clip.mp4", contentType: "video/mp4", sizeBytes: 3, storageAccess: "private", sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(reserve.headers["idempotency-key"]).toBe("idem-42:media:0");
    const create = calls.find((c) => c.url.endsWith("/v1/social/posts"))!;
    expect(create.headers["idempotency-key"]).toBe("idem-42");
    expect(create.body).toEqual({ content: "Hello LinkedIn\n\nhttps://igerald.it", mediaItems: [{ assetId: "sma_1" }], platforms: [{ accountId: "00000000-0000-4000-8000-000000000001", platform: "linkedin", platformSpecificData: { format: "post" } }], publishNow: true });
    expect(calls.every((c) => c.url.startsWith("https://"))).toBe(true);
  });

  it("reports a platform failure, maps later statuses, and never posts TikTok (manual folders)", async () => {
    routes = { "POST /v1/social/posts": () => ({ body: post("failed") }) };
    await expect(getAdapter("linkedin", "superclerk").publish(ctx(), target(), "k")).rejects.toThrow(/Token expired/);
    routes = { "GET /v1/social/posts/*": () => ({ body: post("awaiting_creator") }) };
    expect(await getAdapter("linkedin", "superclerk").getPublishStatus!(ctx(), "post_1")).toMatchObject({ status: "processing" });
    routes = { "GET /v1/social/posts/*": () => ({ body: post("published") }) };
    expect(await getAdapter("linkedin", "superclerk").getPublishStatus!(ctx(), "post_1")).toMatchObject({ status: "published" });
    routes = { "GET /v1/social/posts/*": () => ({ body: post("outcome_unknown") }) };
    expect((await getAdapter("linkedin", "superclerk").getPublishStatus!(ctx(), "post_1")).status).toBe("unknown");
    const v = await getAdapter("tiktok", "superclerk").validatePost(ctx("tiktok"), target({ media: [{ id: "m", filename: "a.mp4", mimeType: "video/mp4", sizeBytes: 1, read: async () => Buffer.from([1]) }] }));
    expect(v.ok).toBe(false);
    expect(() => platformSpecificData("tiktok", target())).toThrow(ProviderError);
  });

  it("checks platform rules before sending and fills the options each platform requires", async () => {
    expect((await getAdapter("instagram", "superclerk").validatePost(ctx("instagram"), target())).issues.map((i) => i.code)).toContain("media_required");
    expect((await getAdapter("linkedin", "superclerk").validatePost(ctx(), target({ body: "x".repeat(3001) }))).ok).toBe(false);
    const yt = platformSpecificData("youtube", target({ title: "My Short", media: [{ id: "m", filename: "a.mp4", mimeType: "video/mp4", sizeBytes: 1, read: async () => Buffer.from([1]) }] }));
    expect(yt).toMatchObject({ title: "My Short", containsSyntheticMedia: true, communityGuidelinesCertified: true, selfDeclaredMadeForKids: false });
    expect(platformSpecificData("instagram", target({ media: [{ id: "m", filename: "a.mp4", mimeType: "video/mp4", sizeBytes: 1, read: async () => Buffer.from([1]) }] }))).toEqual({ format: "reel" });
  });

  it("an expired key and rate limits are classified", async () => {
    routes = { "GET /v1/social/accounts": () => ({ status: 401, body: { error: { code: "unauthorized", message: "Invalid API key" } } }) };
    const h = await getAdapter("linkedin", "superclerk").verifyConnection(ctx());
    expect(h).toMatchObject({ ok: false, status: "error" });
    routes = { "POST /v1/social/posts": () => ({ status: 429, body: { error: { code: "rate_limited", message: "slow down" } } }) };
    await expect(getAdapter("linkedin", "superclerk").publish(ctx(), target(), "k")).rejects.toMatchObject({ options: { category: "rate_limited", retryable: true } });
  });
});
