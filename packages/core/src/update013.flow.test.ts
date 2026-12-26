import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@sm/db";
import { editItemContent, itemVersions, restoreItemVersion, rewriteItem } from "./campaign";
import { generateFromReference, publishBoard, rehearsePublish } from "./manual";
import { getSetting, setSecretSetting, setSetting } from "./settings";

const dbOk = await prisma.$queryRaw`select 1`.then(() => true).catch(() => false), run = Date.now().toString(36);
const content = (hook: string) => ({ hook, body: "A local model keeps documents inside the firm. It answers without sending them to another company, and it costs nothing per question once the computer is paid for.", cta: "", hashtags: ["#localai"] });

describe.skipIf(!dbOk)("Update 013: generate, change, versions, restore, rehearse (database)", () => {
  let owner = "", other = "", brand = "", otherBrand = "", campaign = "", item = "", account = "";
  // The tests bring their own provider and put back what was there. No request reaches it: the first job is never run here.
  const AI = ["ai.provider", "ai.model", "ai.baseUrl", "ai.apiKey"], kept: Awaited<ReturnType<typeof prisma.systemSetting.findMany>> = [];
  beforeAll(async () => {
    kept.push(...await prisma.systemSetting.findMany({ where: { key: { in: AI } } }));
    if (!(await getSetting("ai.provider"))) { await setSetting("ai.provider", "anthropic"); await setSetting("ai.model", "claude-test"); await setSecretSetting("ai.apiKey", "test-only"); }
    owner = (await prisma.user.create({ data: { email: `u13-${run}@test.local`, passwordHash: "x" } })).id; other = (await prisma.user.create({ data: { email: `u13o-${run}@test.local`, passwordHash: "x" } })).id;
    brand = (await prisma.brand.create({ data: { ownerId: owner, name: "U13", slug: `u13-${run}` } })).id; otherBrand = (await prisma.brand.create({ data: { ownerId: other, name: "U13 other", slug: `u13o-${run}` } })).id;
    campaign = (await prisma.campaign.create({ data: { brandId: brand, createdById: owner, instruction: "One LinkedIn post.", status: "review", weekOf: new Date(), config: {}, answers: { item1: { text: JSON.stringify(content("First opening.")), model: "test: writer", at: new Date().toISOString() } } } })).id;
    item = (await prisma.campaignItem.create({ data: { campaignId: campaign, brandId: brand, index: 0, platform: "linkedin", format: "text_post", language: "en", objective: "authority", status: "ready", brief: { subject: "Local AI for small firms", why: "", audience: "", angle: "", clips: [] }, content: content("First opening."), qc: { ok: true, checks: [] } } })).id;
    account = (await prisma.socialAccount.create({ data: { brandId: brand, provider: "telegram", externalAccountId: `tg-${run}`, displayName: "Test channel", status: "connected" } })).id;
  });
  afterAll(async () => { if (!kept.some((k) => k.key === "ai.provider")) { await prisma.systemSetting.deleteMany({ where: { key: { in: AI } } }); for (const k of kept) await setSetting(k.key, k.value); } await prisma.job.deleteMany({ where: { brandId: { in: [brand, otherBrand] } } }); await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } }); await prisma.$disconnect(); });

  it("keeps the present version when the owner edits the words, and sends the piece through the checks again", async () => {
    const r = await editItemContent(owner, item, content("Second opening, written by the owner."));
    expect(r.keptAs).toBe(1);
    const c = await prisma.campaign.findUniqueOrThrow({ where: { id: campaign } }), a = c.answers as Record<string, { text: string; model: string }>;
    expect(JSON.parse(a["item1.v1"]!.text).hook).toBe("First opening."); expect(JSON.parse(a.item1!.text).hook).toMatch(/^Second opening/); expect(a.item1!.model).toBe("edited by the owner");
    expect(c.status).toBe("writing"); expect((await prisma.campaignItem.findUniqueOrThrow({ where: { id: item } })).status).toBe("planned");
  });
  it("refuses words that do not fit the piece, and another owner's piece", async () => {
    await prisma.campaignItem.update({ where: { id: item }, data: { status: "ready" } }); await prisma.campaign.update({ where: { id: campaign }, data: { status: "review" } });
    await expect(editItemContent(owner, item, { hook: "" })).rejects.toThrow(/cannot be saved/);
    await expect(editItemContent(other, item, content("x"))).rejects.toThrow(/not found/i);
    await expect(restoreItemVersion(other, item, 1)).rejects.toThrow(/not found/i);
    await expect(itemVersions(other, item)).rejects.toThrow(/not found/i);
  });
  it("lists every version with its words and brings an earlier one back without losing the present one", async () => {
    const v = await itemVersions(owner, item);
    expect(v.versions.map((x) => [x.version, x.current])).toEqual([[1, false], [2, true]]); expect(v.versions[0]!.text).toMatch(/First opening/); expect(v.versions[1]!.text).toMatch(/Second opening/);
    const r = await restoreItemVersion(owner, item, 1); expect(r.keptAs).toBe(2);
    const a = (await prisma.campaign.findUniqueOrThrow({ where: { id: campaign } })).answers as Record<string, { text: string }>;
    expect(JSON.parse(a.item1!.text).hook).toBe("First opening."); expect(JSON.parse(a["item1.v2"]!.text).hook).toMatch(/^Second opening/); expect(a["item1.v1"]).toBeDefined();
    await expect(restoreItemVersion(owner, item, 9)).rejects.toThrow(/not on file/);
  });
  it("gives the writer the owner's own words when asked to change a piece", async () => {
    await prisma.campaignItem.update({ where: { id: item }, data: { status: "ready", content: content("First opening.") } }); await prisma.campaign.update({ where: { id: campaign }, data: { status: "review" } });
    const r = await rewriteItem(owner, item, "Make the introduction more engaging"); expect(r.version).toBe(3);
    const i = await prisma.campaignItem.findUniqueOrThrow({ where: { id: item } });
    expect((i.brief as { redo?: string }).redo).toMatch(/^The owner asked for this change: Make the introduction more engaging\. Keep everything else that worked\./); expect(i.status).toBe("planned");
  });
  it("rehearses a publication: says what would go and why not, and creates nothing", async () => {
    await prisma.campaignItem.update({ where: { id: item }, data: { status: "ready", content: content("First opening.") } }); await prisma.campaign.update({ where: { id: campaign }, data: { status: "review" } });
    const board = await publishBoard(owner, brand); expect(board.timezone).toBe("Europe/Rome"); expect(board.accounts).toHaveLength(1); expect(board.pieces.map((p) => p.id)).toContain(item);
    const before = await prisma.post.count({ where: { brandId: brand } });
    const r = await rehearsePublish(owner, { brandId: brand, rows: [{ itemId: item, accountId: account, at: null }, { itemId: "missing", accountId: account, at: null }] });
    expect(r.sent).toBe(0); expect(r.created).toBe(0);
    expect(r.rows[0]!.wouldSend).toBe(false); expect(r.rows[0]!.why).toMatch(/made for linkedin; the account is telegram/);   // a piece goes only to an account of its own network
    expect(r.rows[1]!.why).toMatch(/not finished or not in this workspace/);
    expect(await prisma.post.count({ where: { brandId: brand } })).toBe(before);
    await expect(publishBoard(other, brand)).rejects.toThrow(/not found/i);
  });
  it("starts a generation with exactly the outputs and languages the owner chose, and no model chooses them", async () => {
    await prisma.campaign.update({ where: { id: campaign }, data: { status: "review" } });
    const ref = await prisma.videoReference.create({ data: { brandId: brand, createdById: owner, platform: "youtube", url: `https://www.youtube.com/watch?v=u13${run}`, externalId: `u13${run}`, title: "RAG explained", author: "A Channel" } });
    const g = await generateFromReference(owner, { brandId: brand, referenceId: ref.id, how: "", languages: ["en", "it"], outputs: ["instagram_reel", "linkedin_post"], style: "explained" });
    expect(g.pieces).toBe(4); expect(g.instruction).toMatch(/metadata only, the footage was not watched/);
    const c = await prisma.campaign.findUniqueOrThrow({ where: { id: g.campaignId } }), cfg = c.config as { manual: boolean; referenceId: string; lineup: { languages: string[] }; autopilot: { slots: Array<{ platform: string; kind: string; format?: string }>; languages: string[] } };
    expect(cfg.manual).toBe(true); expect(cfg.referenceId).toBe(ref.id); expect(cfg.lineup.languages).toEqual(["en", "it"]);
    expect(cfg.autopilot.slots.map((s) => [s.platform, s.kind, s.format])).toEqual([["instagram", "video", "video_technical"], ["linkedin", "text", "text_post"]]);
    await expect(generateFromReference(owner, { brandId: brand, referenceId: ref.id, how: "", languages: ["en"], outputs: ["youtube_long"], style: "auto" })).rejects.toThrow(/90 seconds/);
    await expect(generateFromReference(other, { brandId: otherBrand, referenceId: ref.id, how: "", languages: ["en"], outputs: ["tiktok_video"], style: "auto" })).rejects.toThrow(/not found/i);   // another owner cannot use this reference
    await prisma.campaign.update({ where: { id: g.campaignId }, data: { status: "stopped" } });
  });
});
