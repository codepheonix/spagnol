/**
 * BrightBean connection per workspace, against a stand-in BrightBean (stubbed fetch) and the real
 * database: who may finish a sign-in, encrypted storage, serialized token rotation, channel
 * import, workspace isolation, the API-key alternative and disconnect.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";

process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.AUTH_SECRET ??= randomBytes(32).toString("base64");
process.env.PUBLIC_APP_URL = "https://igerald.test";

const { prisma } = await import("@sm/db");
const bb = await import("./brightbean.js");
const { buildAccountContext } = await import("./connections.js");
const { getSecretSetting, setSecretSetting } = await import("./settings.js");

let dbOk = false;
try {
  await prisma.$queryRaw`SELECT 1`;
  dbOk = true;
} catch {
  dbOk = false;
}
const run = Date.now().toString(36);
const ISS = "https://api-platform.brightbean.xyz";
const meta = { issuer: ISS, authorization_endpoint: `${ISS}/oauth/authorize/`, token_endpoint: `${ISS}/oauth/token/`, registration_endpoint: `${ISS}/oauth/register`, revocation_endpoint: `${ISS}/oauth/token/`, code_challenge_methods_supported: ["S256"] };
const KEY = `bb_live_${"a".repeat(43)}_${"b".repeat(8)}`;

let channels: any[] = [];
let tokenCalls: Record<string, string>[] = [];
let mcpBearers: string[] = [];
let registered = 0;
let rotation = 0;
let refreshDelayMs = 0;

function stub() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const u = String(url);
      if (u.endsWith("/.well-known/oauth-authorization-server")) return new Response(JSON.stringify(meta));
      if (u === `${ISS}/oauth/register`) {
        registered++;
        return new Response(JSON.stringify({ client_id: `client-${registered}` }), { status: 201 });
      }
      if (u === `${ISS}/oauth/token/`) {
        const f = Object.fromEntries(new URLSearchParams(String(init.body)));
        tokenCalls.push(f);
        if (f.token) return new Response("", { status: 200 }); // revocation
        if (f.grant_type === "authorization_code") return new Response(JSON.stringify({ access_token: "ACCESS-TOKEN-FIRST", refresh_token: "REFRESH-TOKEN-FIRST", expires_in: 3600, scope: "read create_posts publish_directly" }));
        if (refreshDelayMs) await new Promise((r) => setTimeout(r, refreshDelayMs));
        if (f.refresh_token !== (rotation === 0 ? "REFRESH-TOKEN-FIRST" : `R${rotation}`)) return new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
        rotation++;
        return new Response(JSON.stringify({ access_token: `A${rotation}`, refresh_token: `R${rotation}`, expires_in: 3600 }));
      }
      if (u === `${ISS}/api/v1/mcp`) {
        mcpBearers.push(((init.headers ?? {}) as Record<string, string>).authorization ?? "");
        const body = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text: "ok" }, { type: "text", text: JSON.stringify({ data: channels }) }] } }));
      }
      return new Response("not found", { status: 404 });
    }),
  );
}

const ch = (id: string, platform: string, handle: string, extra: Record<string, unknown> = {}) => ({ id, platform, handle, avatarUrl: null, status: "connected", needsReconnect: false, capabilities: { charLimit: 2200 }, ...extra });

describe.skipIf(!dbOk)("BrightBean connection per workspace", () => {
  let owner = "";
  let stranger = "";
  let brandA = "";
  let brandB = "";
  let savedClient: string | null = null;

  beforeAll(async () => {
    savedClient = await getSecretSetting("brightbean.oauthClient");
    await setSecretSetting("brightbean.oauthClient", null);
    owner = (await prisma.user.create({ data: { email: `bb-${run}@example.com`, passwordHash: "x" } })).id;
    stranger = (await prisma.user.create({ data: { email: `bb-x-${run}@example.com`, passwordHash: "x" } })).id;
    brandA = (await prisma.brand.create({ data: { ownerId: owner, name: "iGerald", slug: `bb-a-${run}` } })).id;
    brandB = (await prisma.brand.create({ data: { ownerId: owner, name: "Second company", slug: `bb-b-${run}` } })).id;
  });
  beforeEach(() => {
    stub();
    tokenCalls = [];
    mcpBearers = [];
    refreshDelayMs = 0;
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await prisma.user.deleteMany({ where: { id: { in: [owner, stranger] } } });
    await setSecretSetting("brightbean.oauthClient", savedClient);
  });

  async function connectA(): Promise<string> {
    const { redirectUrl } = await bb.startBrightBeanConnect(owner, brandA);
    return new URL(redirectUrl).searchParams.get("state")!;
  }

  it("starts a sign-in only for the owner, registers once for the exact callback, and uses PKCE S256", async () => {
    await expect(bb.startBrightBeanConnect(stranger, brandA)).rejects.toThrow(/not found/);
    const first = new URL((await bb.startBrightBeanConnect(owner, brandA)).redirectUrl);
    const second = new URL((await bb.startBrightBeanConnect(owner, brandA)).redirectUrl);
    expect(registered).toBe(1);
    expect(first.searchParams.get("redirect_uri")).toBe("https://igerald.test/api/brightbean/callback");
    expect(first.searchParams.get("code_challenge_method")).toBe("S256");
    expect(first.searchParams.get("state")).not.toBe(second.searchParams.get("state"));
    const row = await prisma.oAuthState.findUnique({ where: { state: first.searchParams.get("state")! } });
    expect(row?.codeVerifier).toBeTruthy();
    expect(first.toString()).not.toContain(row!.codeVerifier!);
  });

  it("refuses a return from another user, a cancelled sign-in, and a reused state", async () => {
    const s1 = await connectA();
    await expect(bb.completeBrightBeanConnect({ state: s1, code: "C" }, stranger)).rejects.toThrow(/person who started/);
    await expect(bb.completeBrightBeanConnect({ state: s1, code: "C" }, null)).rejects.toThrow(/person who started/);
    const s2 = await connectA();
    await expect(bb.completeBrightBeanConnect({ state: s2, error: "access_denied" }, owner)).rejects.toThrow(/cancelled/);
    await expect(bb.completeBrightBeanConnect({ state: s2, code: "C" }, owner)).rejects.toThrow(/expired or was already used/);
    await expect(bb.completeBrightBeanConnect({ state: "made-up", code: "C" }, owner)).rejects.toThrow(/not valid/);
    expect(await prisma.brightBeanConnection.findUnique({ where: { brandId: brandA } })).toBeNull();
  });

  it("finishes the sign-in, stores tokens encrypted, imports supported channels and reports the rest", async () => {
    channels = [ch("c-ig", "instagram", "igeraldit"), ch("c-li", "linkedin", "gerald"), ch("c-ma", "mastodon", "g@mastodon.social")];
    const r = await bb.completeBrightBeanConnect({ state: await connectA(), code: "C", iss: ISS }, owner);
    expect(r).toMatchObject({ brandId: brandA, imported: 2, skipped: ["mastodon @g@mastodon.social"] });
    const c = await prisma.brightBeanConnection.findUniqueOrThrow({ where: { brandId: brandA } });
    expect(c.method).toBe("oauth");
    expect(JSON.stringify(c)).not.toMatch(/ACCESS-TOKEN-FIRST|REFRESH-TOKEN-FIRST/);
    expect(tokenCalls[0]).toMatchObject({ grant_type: "authorization_code", code: "C", client_id: "client-1" });
    expect(tokenCalls[0]!.code_verifier).toBeTruthy();
    const accs = await prisma.socialAccount.findMany({ where: { brandId: brandA, backend: "brightbean" }, orderBy: { provider: "asc" } });
    expect(accs.map((a) => [a.provider, a.username, a.status, a.gatewayAccountId])).toEqual([["instagram", "igeraldit", "connected", "c-ig"], ["linkedin", "gerald", "connected", "c-li"]]);
    expect((await bb.brightBeanStatus(owner, brandA)).state).toBe("operational");
    await expect(bb.brightBeanStatus(stranger, brandA)).rejects.toThrow(/not found/);
  });

  it("gives each account its workspace's bearer, refreshing once even when two workers ask at the same time", async () => {
    await prisma.brightBeanConnection.update({ where: { brandId: brandA }, data: { accessExpiresAt: new Date(Date.now() - 1000) } });
    rotation = 0;
    refreshDelayMs = 150;
    const acc = await prisma.socialAccount.findFirstOrThrow({ where: { brandId: brandA, provider: "instagram" } });
    const [a, b] = await Promise.all([buildAccountContext(acc), buildAccountContext(acc)]);
    expect(a.gateway).toMatchObject({ apiKey: "A1", accountId: "c-ig", baseUrl: `${ISS}/api/v1/mcp` });
    expect(b.gateway?.apiKey).toBe("A1");
    expect(tokenCalls.filter((t) => t.grant_type === "refresh_token")).toHaveLength(1);
    // Still fresh: no new refresh.
    await buildAccountContext(acc);
    expect(tokenCalls.filter((t) => t.grant_type === "refresh_token")).toHaveLength(1);
  });

  it("when BrightBean ends the connection, marks it and its accounts for reconnection instead of failing silently", async () => {
    await prisma.brightBeanConnection.update({ where: { brandId: brandA }, data: { accessExpiresAt: new Date(Date.now() - 1000) } });
    rotation = 99; // our stored refresh token no longer matches → invalid_grant
    const acc = await prisma.socialAccount.findFirstOrThrow({ where: { brandId: brandA, provider: "instagram" } });
    await expect(buildAccountContext(acc)).rejects.toMatchObject({ options: { category: "auth_expired" } });
    expect((await prisma.brightBeanConnection.findUniqueOrThrow({ where: { brandId: brandA } })).status).toBe("needs_reconnect");
    expect((await prisma.socialAccount.findUniqueOrThrow({ where: { id: acc.id } })).status).toBe("needs_reconnect");
    expect((await bb.brightBeanStatus(owner, brandA)).state).toBe("needs_reconnect");
  });

  it("keeps workspaces apart: the second company has its own key and never sees the first one's channels", async () => {
    channels = [ch("c-fb", "facebook", "Second company page")];
    await expect(bb.connectBrightBeanWithKey(owner, brandB, "not-a-key")).rejects.toThrow(/doesn't look like/);
    await expect(bb.connectBrightBeanWithKey(stranger, brandB, KEY)).rejects.toThrow(/not found/);
    const r = await bb.connectBrightBeanWithKey(owner, brandB, KEY);
    expect(r.imported).toBe(1);
    expect(mcpBearers.at(-1)).toBe(`Bearer ${KEY}`);
    const accB = await prisma.socialAccount.findMany({ where: { brandId: brandB } });
    expect(accB.map((a) => a.gatewayAccountId)).toEqual(["c-fb"]);
    const ctx = await buildAccountContext(accB[0]!);
    expect(ctx.gateway?.apiKey).toBe(KEY);
    const row = await prisma.brightBeanConnection.findUniqueOrThrow({ where: { brandId: brandB } });
    expect(JSON.stringify(row)).not.toContain(KEY);
  });

  it("a channel no longer shared is marked disconnected (history kept); disconnect revokes and keeps the accounts' posts", async () => {
    channels = [];
    await bb.syncBrightBeanAccounts(owner, brandB);
    expect((await prisma.socialAccount.findFirstOrThrow({ where: { brandId: brandB } })).status).toBe("disconnected");
    // Reconnect A by OAuth, then disconnect it: the refresh token is revoked on BrightBean.
    channels = [ch("c-ig", "instagram", "igeraldit")];
    await bb.completeBrightBeanConnect({ state: await connectA(), code: "C" }, owner);
    tokenCalls = [];
    await bb.disconnectBrightBean(owner, brandA);
    expect(tokenCalls).toEqual([expect.objectContaining({ token: "REFRESH-TOKEN-FIRST", client_id: "client-1" })]);
    expect(await prisma.brightBeanConnection.findUnique({ where: { brandId: brandA } })).toBeNull();
    expect(await prisma.socialAccount.count({ where: { brandId: brandA, backend: "brightbean", status: { not: "disconnected" } } })).toBe(0);
    expect(await prisma.socialAccount.count({ where: { brandId: brandA, backend: "brightbean" } })).toBe(2);
  });
});
