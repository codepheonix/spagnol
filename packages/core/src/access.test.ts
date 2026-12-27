/**
 * Keys for an outside assistant: scopes, workspace isolation, rehearsal, idempotency, revocation, and the rule that a key
 * never approves a piece that speaks about the law. No network is used and nothing is published.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.AUTH_SECRET ??= randomBytes(32).toString("base64");
const { prisma } = await import("@sm/db");
const acc = await import("./access.js");

let dbOk = false;
try { await prisma.$queryRaw`SELECT 1`; dbOk = true; } catch { dbOk = false; }
const run = Date.now().toString(36), APP = "https://app.test";

describe.skipIf(!dbOk)("assistant keys", () => {
  let owner = "", other = "", brandId = "", otherBrand = "", accountId = "", ready = "", legal = "", held = "", campaignId = "", foreign = "";
  const key = async (scopes: string[], extra: object = {}) => { const r = await acc.createApiToken(owner, acc.apiTokenSchema.parse({ brandId, name: "Claude", scopes, ...extra })); return { ...r, ctx: await acc.authenticateApiToken(`Bearer ${r.token}`) }; };
  const item = (index: number, status: string, qc: object) => prisma.campaignItem.create({ data: { campaignId, brandId, index, platform: "linkedin", format: "text_post", language: "en", objective: "authority", status, brief: { subject: "Local AI for small firms", why: "", audience: "", angle: "", clips: [] }, content: { hook: "A local model keeps documents inside the firm.", body: "It answers on the firm's own computer. It is slower than a cloud service on a small machine.", cta: "Write to us for a first conversation.", hashtags: ["#ai", "#smallbusiness"] }, qc } });

  beforeAll(async () => {
    owner = (await prisma.user.create({ data: { email: `ak-${run}@test.local`, passwordHash: "x" } })).id;
    other = (await prisma.user.create({ data: { email: `ak2-${run}@test.local`, passwordHash: "x" } })).id;
    brandId = (await prisma.brand.create({ data: { ownerId: owner, name: "Keys test", slug: `ak-${run}` } })).id;
    otherBrand = (await prisma.brand.create({ data: { ownerId: other, name: "Someone else", slug: `ak2-${run}` } })).id;
    accountId = (await prisma.socialAccount.create({ data: { brandId, provider: "linkedin", backend: "native", externalAccountId: `li-${run}`, displayName: "Test page", status: "connected" } })).id;
    campaignId = (await prisma.campaign.create({ data: { brandId, createdById: owner, instruction: "One LinkedIn post.", status: "review", weekOf: new Date(), config: {} } })).id;
    ready = (await item(0, "ready", { ok: true, checks: [] })).id;
    legal = (await item(1, "ready", { ok: true, checks: [], legal: { needed: true, verified: true, unsupported: [], claims: [] } })).id;
    held = (await item(2, "held", { ok: false, checks: [{ name: "Absolute promises", level: "critical", ok: false, detail: "\"no latency\"" }] })).id;
    const fc = await prisma.campaign.create({ data: { brandId: otherBrand, createdById: other, instruction: "x", status: "review", weekOf: new Date(), config: {} } });
    foreign = (await prisma.campaignItem.create({ data: { campaignId: fc.id, brandId: otherBrand, index: 0, platform: "linkedin", format: "text_post", language: "en", objective: "authority", status: "ready", brief: {}, qc: { ok: true, checks: [] } } })).id;
  });
  afterAll(async () => { await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } }); await prisma.$disconnect(); });

  it("stores only a fingerprint, and refuses unknown, expired and revoked keys the same way", async () => {
    const k = await key(["preview"]);
    expect(k.token).toMatch(/^igr_[A-Za-z0-9_-]{43}$/);
    const row = await prisma.apiToken.findUniqueOrThrow({ where: { id: k.id } });
    expect(JSON.stringify(row)).not.toContain(k.token); expect(row.tokenHash).toHaveLength(64); expect(row.live).toBe(false); expect(row.expiresAt!.getTime()).toBeGreaterThan(Date.now());
    expect((await acc.listApiTokens(owner, brandId))[0]).not.toHaveProperty("tokenHash");
    for (const bad of [null, "", "Bearer igr_wrongwrongwrongwrongwrongwrong", k.token, `Basic ${k.token}`]) await expect(acc.authenticateApiToken(bad)).rejects.toMatchObject({ status: 401, code: "token_invalid" });
    await prisma.apiToken.update({ where: { id: k.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(acc.authenticateApiToken(`Bearer ${k.token}`)).rejects.toMatchObject({ code: "token_invalid" });
    const k2 = await key(["preview"]); await acc.revokeApiToken(owner, k2.id);
    await expect(acc.authenticateApiToken(`Bearer ${k2.token}`)).rejects.toMatchObject({ code: "token_invalid" });
    await expect(acc.revokeApiToken(other, k.id)).rejects.toMatchObject({ status: 404 });
    await expect(acc.createApiToken(other, acc.apiTokenSchema.parse({ brandId, name: "Intruder", scopes: ["preview"] }))).rejects.toMatchObject({ status: 404 });
    await expect(acc.createApiToken(owner, acc.apiTokenSchema.parse({ brandId, name: "Live for nothing", scopes: ["preview"], live: true }))).rejects.toMatchObject({ code: "token_live_unneeded" });
  });

  it("does only what its scopes name, and lists only those tools", async () => {
    const k = await key(["preview"]);
    const list = await acc.mcpAnswer(k.ctx, { jsonrpc: "2.0", id: 1, method: "tools/list" }, APP) as { result: { tools: Array<{ name: string }> } };
    expect(list.result.tools.map((t) => t.name).sort()).toEqual(["accounts", "automation_status", "capabilities", "get_preview", "list_campaigns", "list_company_pages", "list_content", "list_personal_profiles", "prepare_multiplatform_campaign", "reference_details", "references", "status", "versions"]);
    const no = await acc.callApiTool(k.ctx, "approve", { itemId: ready, idempotency_key: "approve-0001" }, APP);
    expect(no).toMatchObject({ ok: false, result: { code: "scope_missing", needs: "approve" } });
    expect((await prisma.campaignItem.findUniqueOrThrow({ where: { id: ready } })).status).toBe("ready");
    const st = await acc.callApiTool(k.ctx, "status", { campaignId }, APP);
    expect(st.ok).toBe(true); expect((st.result.pieces as Array<{ needsPersonForLaw: boolean; status: string; heldBecause: string | null }>).map((p) => [p.status, p.needsPersonForLaw])).toEqual([["ready", false], ["ready", true], ["held", false]]);
    expect((st.result.pieces as Array<{ heldBecause: string | null }>)[2]!.heldBecause).toMatch(/Absolute promises/);
    expect(await prisma.apiCall.count({ where: { tokenId: k.id } })).toBe(2);   // the refusal is in the history too
    const init = await acc.mcpAnswer(k.ctx, { jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18" } }, APP) as { result: { instructions: string; serverInfo: { name: string } } };
    expect(init.result.serverInfo.name).toBe("igerald"); expect(init.result.instructions).toMatch(/in rehearsal/);
    expect(await acc.mcpAnswer(k.ctx, { jsonrpc: "2.0", method: "notifications/initialized" }, APP)).toBeNull();
    expect(await acc.mcpAnswer(k.ctx, { jsonrpc: "2.0", id: 9, method: "resources/list" }, APP)).toMatchObject({ error: { code: -32601 } });
  });

  it("stays inside its workspace", async () => {
    const k = await key(["preview", "approve", "cancel", "analytics"]);
    const fcamp = (await prisma.campaignItem.findUniqueOrThrow({ where: { id: foreign } })).campaignId;
    for (const [tool, args] of [["status", { campaignId: fcamp }], ["analytics", { campaignId: fcamp }], ["approve", { itemId: foreign, idempotency_key: "foreign-0001" }], ["cancel", { itemId: foreign, idempotency_key: "foreign-0002" }]] as const) {
      const r = await acc.callApiTool(k.ctx, tool, args, APP); expect(r.ok, tool).toBe(false); expect(r.result.code, tool).toBe("not_found");
    }
    expect((await prisma.campaignItem.findUniqueOrThrow({ where: { id: foreign } })).status).toBe("ready");
  });

  it("never approves a piece that speaks about the law or one held back; approves a clean one once", async () => {
    const k = await key(["approve"]);
    expect(await acc.callApiTool(k.ctx, "approve", { itemId: legal, idempotency_key: "approve-legal-1" }, APP)).toMatchObject({ ok: false, result: { code: "needs_person" } });
    expect(await acc.callApiTool(k.ctx, "approve", { itemId: held, idempotency_key: "approve-held-1" }, APP)).toMatchObject({ ok: false, result: { code: "item_state" } });
    const a = await acc.callApiTool(k.ctx, "approve", { itemId: ready, idempotency_key: "approve-ready-1" }, APP); expect(a).toMatchObject({ ok: true, result: { status: "approved" } });
    // The same request again does nothing twice and says so; the same key for another request is refused.
    expect(await acc.callApiTool(k.ctx, "approve", { itemId: ready, idempotency_key: "approve-ready-1" }, APP)).toMatchObject({ ok: true, result: { status: "approved", repeated: true } });
    expect(await acc.callApiTool(k.ctx, "approve", { itemId: legal, idempotency_key: "approve-ready-1" }, APP)).toMatchObject({ ok: false, result: { code: "idempotency_conflict" } });
    expect(await acc.callApiTool(k.ctx, "approve", { itemId: ready }, APP)).toMatchObject({ ok: false, result: { code: "bad_arguments" } });
    expect(await prisma.auditLog.count({ where: { brandId, action: "api.approve" } })).toBeGreaterThanOrEqual(3);
  });

  it("rehearses scheduling and publishing: every check, nothing sent", async () => {
    const k = await key(["schedule", "publish", "preview"]), at = new Date(Date.now() + 3 * 86_400_000).toISOString(), posts = await prisma.post.count({ where: { brandId } });
    const acct = await acc.callApiTool(k.ctx, "accounts", {}, APP); expect((acct.result.accounts as Array<{ id: string }>)[0]!.id).toBe(accountId); expect(acct.result.liveKey).toBe(false);
    // not approved yet → refused; an approved piece → rehearsed
    expect(await acc.callApiTool(k.ctx, "schedule", { itemId: legal, accountId, at, idempotency_key: "sched-legal-01" }, APP)).toMatchObject({ ok: false, result: { code: "item_not_approved" } });
    const r = await acc.callApiTool(k.ctx, "schedule", { itemId: ready, accountId, at, idempotency_key: "sched-ready-01" }, APP);
    if (r.ok) { expect(r.result).toMatchObject({ rehearsal: true, sent: false, would: { itemId: ready, at } }); }
    else expect(r.result.code).toBe("item_export_only");   // no publishing route for this network in the test database: refused before anything is sent
    const p = await acc.callApiTool(k.ctx, "publish", { itemId: ready, accountId: "nope-nope", idempotency_key: "pub-ready-0001" }, APP); expect(p).toMatchObject({ ok: false, result: { code: "item_bad_account" } });
    expect(await prisma.post.count({ where: { brandId } })).toBe(posts);
    expect((await prisma.campaignItem.findUniqueOrThrow({ where: { id: ready } })).status).toBe("approved");
    expect(await acc.callApiTool(k.ctx, "schedule", { itemId: ready, accountId, at: new Date(Date.now() - 60_000).toISOString(), idempotency_key: "sched-past-001" }, APP)).toMatchObject({ ok: false });
  });

  it("stops creating content at the key's spending limit, and slows a key that calls too fast", async () => {
    const k = await key(["generate"], { spendLimitUsd: 1 });
    await prisma.aiUsage.create({ data: { brandId, role: "writing", provider: "openai", model: "x", costUsd: 1.5, basis: "provider", ms: 1 } });
    expect(await acc.callApiTool(k.ctx, "create_content", { instruction: "Make one LinkedIn post about local AI.", idempotency_key: "create-000001" }, APP)).toMatchObject({ ok: false, result: { code: "token_spend_limit" } });
    expect(await prisma.campaign.count({ where: { brandId } })).toBe(1);
    await expect(acc.assertApiRate(k.ctx, 1)).rejects.toMatchObject({ status: 429 });
    await expect(acc.assertApiRate(k.ctx, 60)).resolves.toBeUndefined();
  });
});
