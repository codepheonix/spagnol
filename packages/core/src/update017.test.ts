/**
 * Update 017: an outside assistant writes a run and is connected by signing in. A stand-in plays the assistant; no network is used,
 * nothing is published. It proves our side, not that Claude or ChatGPT accept it.
 */
import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
process.env.PUBLIC_APP_URL = "https://app.test";
const { prisma } = await import("@sm/db");
const acc = await import("./access"), con = await import("./assistant-connect"), wr = await import("./assistant-writer"), camp = await import("./campaign"), { generateFromReference } = await import("./manual");
const dbOk = await prisma.$queryRaw`select 1`.then(() => true).catch(() => false), run = Date.now().toString(36);
const CLAUDE = "https://claude.ai/api/mcp/auth_callback", GPT = "https://chatgpt.com/connector/oauth/abc_123";
const pkce = () => { const v = randomBytes(40).toString("base64url"); return { v, c: createHash("sha256").update(v).digest("base64url") }; };

describe("Update 017: who may receive an answer", () => {
  it("knows Claude, ChatGPT and the owner's own computer, and nobody else", () => {
    expect([CLAUDE, "https://claude.com/api/mcp/auth_callback", GPT, "https://chatgpt.com/connector_platform_oauth_redirect", "http://localhost:3118/callback"].map(con.assistantOf)).toEqual(["Claude", "Claude", "ChatGPT", "ChatGPT", "A program on your computer"]);
    for (const u of ["https://claude.ai.evil.com/api/mcp/auth_callback", "https://evil.com/api/mcp/auth_callback", "http://claude.ai/api/mcp/auth_callback", "https://claude.ai/api/mcp/auth_callback?x=1", "https://claude.ai:8443/api/mcp/auth_callback", "https://a@claude.ai/api/mcp/auth_callback", "https://chatgpt.com/connector/oauth/../../x", "http://localhost.evil.com:80/callback", "http://192.168.1.2:80/callback", "javascript:alert(1)", ""]) expect(con.assistantOf(u), u).toBeNull();
  });
});

describe.skipIf(!dbOk)("Update 017: connecting and writing (database)", () => {
  let owner = "", other = "", brand = "", otherBrand = "", timer: NodeJS.Timeout, busy = false;
  beforeAll(async () => {
    owner = (await prisma.user.create({ data: { email: `u17-${run}@test.local`, passwordHash: "x" } })).id; other = (await prisma.user.create({ data: { email: `u17o-${run}@test.local`, passwordHash: "x" } })).id;
    brand = (await prisma.brand.create({ data: { ownerId: owner, name: "U17", slug: `u17-${run}` } })).id; otherBrand = (await prisma.brand.create({ data: { ownerId: other, name: "U17 other", slug: `u17o-${run}` } })).id;
    // Stands in for the job runner, for this workspace only.
    timer = setInterval(async () => { if (busy) return; busy = true; try { for (const j of await prisma.job.findMany({ where: { brandId: brand, type: "campaign_run", status: "queued" } })) { await prisma.job.update({ where: { id: j.id }, data: { status: "succeeded" } }); await camp.campaignRunJob((j.payload as { campaignId: string }).campaignId); } } finally { busy = false; } }, 100);
  });
  afterAll(async () => { clearInterval(timer); await new Promise((r) => setTimeout(r, 300)); await prisma.job.deleteMany({ where: { brandId: { in: [brand, otherBrand] } } }); await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } }); await prisma.assistantClient.deleteMany({ where: { name: `T ${run}` } }); await prisma.$disconnect(); });
  const client = async (uri = CLAUDE) => (await con.registerAssistant({ client_name: `T ${run}`, redirect_uris: [uri] })).client_id as string;
  const ask = (id: string, c: string, uri = CLAUDE, extra: object = {}) => ({ response_type: "code", client_id: id, redirect_uri: uri, state: "s1", code_challenge: c, code_challenge_method: "S256", resource: "https://app.test/api/mcp", ...extra });
  const connect = async (uri = CLAUDE) => { const id = await client(uri), p = pkce(), to = new URL(await con.answerConnect(owner, ask(id, p.c, uri), { allow: true, brandId: brand, scopes: ["write", "preview"] })); return { id, p, to, code: to.searchParams.get("code")!, uri }; };
  const swap = (x: { id: string; p: { v: string }; code: string; uri: string }, o: object = {}) => con.assistantToken({ grant_type: "authorization_code", client_id: x.id, redirect_uri: x.uri, code: x.code, code_verifier: x.p.v, ...o }) as Promise<{ access_token: string; refresh_token: string; scope: string }>;

  it("gives a working key after the owner's yes, never live, only for what was ticked", async () => {
    const x = await connect(); expect(x.to.origin + x.to.pathname).toBe(CLAUDE); expect(x.to.searchParams.get("state")).toBe("s1"); expect(x.to.searchParams.get("iss")).toBe("https://app.test");
    const t = await swap(x), c = await acc.authenticateApiToken(`Bearer ${t.access_token}`);
    expect(c).toMatchObject({ ownerId: owner, brandId: brand, live: false, spendLimitUsd: 0, name: "Claude" }); expect([...c.scopes].sort()).toEqual(["preview", "write"]);
    const row = await prisma.apiToken.findUniqueOrThrow({ where: { id: c.tokenId } }); expect(JSON.stringify(row)).not.toContain(t.access_token); expect(JSON.stringify(row)).not.toContain(t.refresh_token); expect(row.expiresAt!.getTime() - Date.now()).toBeLessThanOrEqual(3600_000);
    // Connecting again replaces it.
    await swap(await connect()); await expect(acc.authenticateApiToken(`Bearer ${t.access_token}`)).rejects.toThrow(/not valid/);
  });
  it("sends nothing but a refusal when the owner says no", async () => { const id = await client(), u = new URL(await con.answerConnect(owner, ask(id, pkce().c), { allow: false, brandId: "", scopes: [] })); expect(u.searchParams.get("error")).toBe("access_denied"); expect(u.searchParams.get("code")).toBeNull(); });
  it("refuses a stolen or altered request", async () => {
    await expect(con.registerAssistant({ redirect_uris: ["https://evil.com/cb"] })).rejects.toThrow(/Only Claude/); await expect(con.registerAssistant({ redirect_uris: [CLAUDE, "https://evil.com/cb"] })).rejects.toThrow(/Only Claude/);
    const id = await client(), c = pkce().c, no = (q: object) => expect(con.readConnectRequest(q as never)).rejects.toThrow();
    await no(ask(id, c, GPT)); await no(ask("nobody", c)); await no(ask(id, c, CLAUDE, { code_challenge_method: "plain" })); await no(ask(id, "short")); await no(ask(id, c, CLAUDE, { resource: "https://evil.com/api/mcp" })); await no(ask(id, c, CLAUDE, { response_type: "token" }));
    await expect(con.answerConnect(owner, ask(id, c), { allow: true, brandId: otherBrand, scopes: ["write"] })).rejects.toThrow(/Workspace not found/);
    expect((await con.readConnectRequest(ask(id, c, CLAUDE, { scope: "publish approve schedule write" }))).scopes).toEqual(["write"]);   // sending is never given this way
    const x = await connect(), y = await client();
    await expect(swap(x, { code_verifier: randomBytes(40).toString("base64url") })).rejects.toThrow(); await expect(swap(x, { client_id: y })).rejects.toThrow(); await expect(swap(x, { redirect_uri: GPT })).rejects.toThrow();
    const t = await swap(x); await expect(swap(x)).rejects.toThrow(); await expect(acc.authenticateApiToken(`Bearer ${t.access_token}`)).rejects.toThrow(/not valid/);   // a code used twice ends what it gave
    const z = await connect(); await prisma.assistantCode.updateMany({ where: { clientId: z.id }, data: { expiresAt: new Date(0) } }); await expect(swap(z)).rejects.toThrow();
  });
  it("renews with a secret that changes, and ends the connection when an old one comes back", async () => {
    const x = await connect(GPT), t = await swap(x), again = (r: string, id = x.id) => con.assistantToken({ grant_type: "refresh_token", client_id: id, refresh_token: r }) as Promise<{ access_token: string; refresh_token: string }>;
    await expect(again(t.refresh_token, "other")).rejects.toThrow();
    const n = await again(t.refresh_token); expect(n.refresh_token).not.toBe(t.refresh_token); await expect(acc.authenticateApiToken(`Bearer ${t.access_token}`)).rejects.toThrow(); const c = await acc.authenticateApiToken(`Bearer ${n.access_token}`); expect(c.name).toBe("ChatGPT");
    await expect(again(t.refresh_token)).rejects.toThrow(); expect((await prisma.apiToken.findUniqueOrThrow({ where: { id: c.tokenId } })).revokedAt).toBeNull();   // a repeat right away: refused, not punished
    await prisma.apiToken.update({ where: { id: c.tokenId }, data: { refreshedAt: new Date(Date.now() - 10 * 60_000) } });
    await expect(again(t.refresh_token)).rejects.toThrow(); await expect(again(n.refresh_token)).rejects.toThrow(); expect((await prisma.apiToken.findUniqueOrThrow({ where: { id: c.tokenId } })).revokedAt).not.toBeNull();
  });

  const post = { hook: "Your documents can stay in your office.", body: "A local model runs on a computer you own. It reads a document and answers without sending it to another company.\n\nIt needs a computer with enough memory, and its answers still have to be read by a person.", cta: "", hashtags: ["#localai", "#privacy", "#documents"] };
  it("lets a connected assistant plan and write a whole run with no AI key in the app, and leaves it for the owner", async () => {
    const c = await acc.authenticateApiToken(`Bearer ${(await swap(await connect())).access_token}`), call = async (n: string, a: object) => { const r = await acc.callApiTool(c, n, a, "https://app.test"); return r as { ok: boolean; result: Record<string, unknown> & { task: { task_id: string; step: string; instructions: string; request: string } | null; state: string; pieces: Array<{ status: string; item_id: string }> } }; };
    const s = await call("write_start", { how: "A post about private AI for a small office", languages: ["en"], outputs: ["linkedin_post"], idempotency_key: "start-0001" });
    expect(s.ok, JSON.stringify(s.result)).toBe(true); expect(s.result.state).toBe("write"); expect(s.result.task!.step).toBe("plan"); expect(s.result.task!.request).toContain("private AI for a small office");
    const bad = await call("write_submit", { task_id: s.result.task!.task_id, answer: "Sure! Here is my plan.", idempotency_key: "sub-0001" }); expect(bad.ok).toBe(false); expect(String(bad.result.error)).toMatch(/still open/);
    const format = /Format: (\w+)/.exec(s.result.task!.request)![1]!, pillar = /Pillars: "([^"]+)"/.exec(s.result.task!.request)?.[1] ?? "General";
    const p = await call("write_submit", { task_id: s.result.task!.task_id, answer: { items: [{ format, pillar, subject: "Keeping office documents private with a local AI model", why: "Offices handle confidential files every day.", audience: "Owners of small offices", angle: "Start from the drawer where the files already are.", source: 0 }] }, idempotency_key: "sub-0002" });
    expect(p.ok, JSON.stringify(p.result)).toBe(true); expect(p.result.state, JSON.stringify(p.result)).toBe("write"); expect(p.result.task!.step).toMatch(/^item1/);
    const same = await call("write_submit", { task_id: s.result.task!.task_id, answer: {}, idempotency_key: "sub-0003" }); expect(same.result.code).toBe("task_answered");
    let r = await call("write_submit", { task_id: p.result.task!.task_id, answer: post, idempotency_key: "sub-0004" });
    if (r.result.state === "write") r = await call("write_submit", { task_id: r.result.task!.task_id, answer: post, idempotency_key: "sub-0005" });
    expect(r.result.state, JSON.stringify(r.result).slice(0, 1500)).toBe("finished"); expect(r.result.pieces.map((x) => x.status), JSON.stringify((await prisma.campaignItem.findFirst({ where: { brandId: brand } }))?.qc)).toEqual(["ready"]);
    const row = await prisma.campaign.findFirstOrThrow({ where: { brandId: brand } }); expect(row.aiProvider).toBe("assistant"); expect((row.answers as Record<string, { model: string }>).item1!.model).toBe("assistant: Claude");
    expect(await prisma.post.count({ where: { brandId: brand } })).toBe(0);
    // The owner asks for a change: the same assistant writes it, the earlier version stays.
    const w = await call("write_again", { itemId: r.result.pieces[0]!.item_id, change: "Start with a question", idempotency_key: "again-001" }); expect(w.result.state).toBe("write"); expect(w.result.task!.request).toContain("Start with a question");
    const v = await call("write_submit", { task_id: w.result.task!.task_id, answer: { ...post, hook: "Where do your documents go when you ask an AI?" }, idempotency_key: "sub-0006" }); expect(v.result.state).toBe("finished");
    expect((await camp.itemVersions(owner, r.result.pieces[0]!.item_id)).versions.map((x) => x.current)).toEqual([false, true]);
  }, 60_000);
  it("accepts a pasted answer from the owner, and nobody else's", async () => {
    const g = await generateFromReference(owner, { brandId: brand, how: "A post about keeping invoices private", languages: ["en"], outputs: ["linkedin_post"], writer: "assistant" }), s = await wr.nextForAssistant(owner, brand, g.campaignId);
    expect(s.state).toBe("write"); expect(wr.pasteText(s.task!)).toContain("JSON object only");
    await expect(wr.submitAssistantAnswer(other, brand, s.task!.task_id, "{}", "x")).rejects.toThrow(/not found/); await expect(wr.submitAssistantAnswer(other, otherBrand, s.task!.task_id, "{}", "x")).rejects.toThrow(/not found/); await expect(wr.assistantState(other, brand, g.campaignId)).rejects.toThrow(/not found/);
    expect(await camp.nudgeCampaigns(Date.now() + 3600_000)).toBeGreaterThanOrEqual(0); expect(await prisma.job.count({ where: { brandId: brand, status: "queued", dedupeKey: { contains: `${g.campaignId}:nudge` } } })).toBe(0);
    expect((await wr.submitAssistantAnswer(owner, brand, s.task!.task_id, '```json\n{"items":[]}\n```', "ChatGPT (pasted)")).step).toBe("plan");
    await camp.cancelCampaign(owner, g.campaignId); expect((await wr.assistantState(owner, brand, g.campaignId))!.state).toBe("stopped");
  }, 30_000);
  it("does not let a key without the permission write", async () => {
    const k = await acc.createApiToken(owner, acc.apiTokenSchema.parse({ brandId: brand, name: "Reader", scopes: ["preview"] })), r = await acc.callApiTool(await acc.authenticateApiToken(`Bearer ${k.token}`), "write_next", {}, "https://app.test"); expect(r.ok).toBe(false); expect(r.result.needs).toBe("write");
  });
});
