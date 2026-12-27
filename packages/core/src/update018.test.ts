import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
process.env.AUTH_SECRET ??= randomUUID() + randomUUID();
process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
const { prisma } = await import("@sm/db");
const pl = await import("./preview-link"), au = await import("./automation"), v = await import("./viral"), acc = await import("./access"), tk = await import("./tiktok-social");
let ready = false; try { await prisma.$queryRaw`SELECT 1`; ready = true; } catch { ready = false; }

describe("Update 018: rules", () => {
  it("reads a LinkedIn post's author and first words from its address, and says where they come from", () => {
    expect(v.linkedinWords("https://www.linkedin.com/posts/some-one_hermes-can-now-set-up-local-ai-activity-7504570247522463745-RDFQ")).toEqual({ author: "some-one", title: "hermes can now set up local ai … (from the address)" });
    expect(v.linkedinWords("https://www.linkedin.com/feed/update/urn:li:activity:7504570247522463745")).toBeNull();
  });
  it("tells a company page from a person, and says unknown rather than guess", async () => {
    const { linkedinKind } = await import("@sm/integrations"), pages = [{ id: "12345678", vanityName: "acme-corp" }];
    expect(linkedinKind({ platformUserId: "12345678" }, pages)).toEqual({ type: "organization", organizationId: "12345678" }); expect(linkedinKind({ profileUrl: "https://www.linkedin.com/company/acme-corp" }, pages)).toEqual({ type: "organization", organizationId: "12345678" });
    expect(linkedinKind({ platformUserId: "abcDEF", profileUrl: "https://www.linkedin.com/in/someone" }, pages).type).toBe("personal"); expect(linkedinKind({ platformUserId: "abcDEF" }, pages).type).toBe("unknown");
    const { destinationRefused } = await import("./campaign"); for (const destination of ["company", "personal"]) expect(destinationRefused({ brief: { destination } }, { provider: "linkedin", accountType: "unknown" })).toMatch(/cannot tell/);
  });
  it("a cycle begins at the next step of its own clock", () => {
    expect(au.nextCycle("6h", new Date("2026-12-27T19:40:00Z")).toISOString()).toBe("2026-12-28T00:00:00.000Z"); expect(au.nextCycle("3h", new Date("2026-12-27T18:00:00Z")).toISOString()).toBe("2026-12-27T21:00:00.000Z");
  });
});

describe.skipIf(!ready)("Update 018: previews, lists and automation", () => {
  const app = "https://app.example", ids: { owner: string; brand: string; other: string; otherBrand: string; media: string; item: string; campaign: string } = {} as never;
  beforeAll(async () => {
    const mk = async () => { const u = await prisma.user.create({ data: { email: `u018-${randomUUID()}@example.com`, passwordHash: "x" } }); return { u: u.id, b: (await prisma.brand.create({ data: { ownerId: u.id, name: "W", slug: `w-${randomUUID()}` } })).id }; };
    const a = await mk(), b = await mk(); ids.owner = a.u; ids.brand = a.b; ids.other = b.u; ids.otherBrand = b.b;
    ids.media = (await prisma.mediaAsset.create({ data: { brandId: a.b, storageKey: `t/${randomUUID()}.mp4`, originalName: "v.mp4", mimeType: "video/mp4", sizeBytes: 10, status: "ready", durationMs: 51_310, width: 1080, height: 1920 } })).id;
    const c = await prisma.campaign.create({ data: { brandId: a.b, createdById: a.u, instruction: "Teach the context window", status: "ready", weekOf: new Date() } }); ids.campaign = c.id;
    ids.item = (await prisma.campaignItem.create({ data: { campaignId: c.id, brandId: a.b, index: 0, platform: "linkedin", format: "text_post", language: "en", status: "ready", brief: { subject: "S", destination: "company", sources: [{ title: "Doc", url: "https://example.com/d" }] }, content: { hook: "Opening line", body: "The body.", cta: "Write to us.", hashtags: ["#AI"] }, mediaIds: [ids.media] } })).id;
  });
  afterAll(async () => { await prisma.user.deleteMany({ where: { id: { in: [ids.owner, ids.other].filter(Boolean) } } }); });
  const ctx = async (owner: string, brandId: string, scopes: string[]) => { const t = await acc.createApiToken(owner, acc.apiTokenSchema.parse({ brandId, name: "Tester", scopes })); return acc.authenticateApiToken(`Bearer ${t.token}`); };

  it("a preview link plays one file for an hour and nothing else", async () => {
    const now = Date.now(), t = pl.previewUrl(app, ids.media, now).split("/preview/")[1]!;
    expect((await pl.previewAsset(t, now))?.id).toBe(ids.media);
    expect(await pl.previewAsset(t, now + pl.PREVIEW_TTL_MS + 2000)).toBeNull();
    const [id, end, sig] = t.split("."); expect(await pl.previewAsset(`${id}.${Number(end) + 999}.${sig}`, now)).toBeNull(); expect(await pl.previewAsset(`cmxxxxxxxxxxxxxxxxxxx.${end}.${sig}`, now)).toBeNull(); expect(await pl.previewAsset("../../etc/passwd", now)).toBeNull();
    await prisma.brand.update({ where: { id: ids.brand }, data: { archivedAt: new Date() } }); expect(await pl.previewAsset(t, now)).toBeNull(); await prisma.brand.update({ where: { id: ids.brand }, data: { archivedAt: null } });
  });
  it("lists campaigns and content of its own workspace only", async () => {
    const mine = await ctx(ids.owner, ids.brand, ["preview", "analytics"]), theirs = await ctx(ids.other, ids.otherBrand, ["preview", "analytics"]);
    const camps = await acc.callApiTool(mine, "list_campaigns", {}, app); expect((camps.result.campaigns as Array<{ campaignId: string }>).map((x) => x.campaignId)).toEqual([ids.campaign]);
    const one = await acc.callApiTool(mine, "get_preview", { item_id: ids.item }, app); expect(one.result).toMatchObject({ destination: "company", sources: [{ title: "Doc" }], files: [{ kind: "video", seconds: 51 }] }); expect(String(one.result.text)).toContain("Opening line");
    expect((await acc.callApiTool(theirs, "get_preview", { item_id: ids.item }, app)).ok).toBe(false); expect((await acc.callApiTool(theirs, "list_content", {}, app)).result.content).toEqual([]); expect((await acc.callApiTool(theirs, "list_campaigns", {}, app)).result.campaigns).toEqual([]);
    expect((await acc.callApiTool(mine, "publication_receipts", {}, app)).result.receipts).toEqual([]);
  });
  it("says what runs on its own from records: off means no next run", async () => {
    expect((await au.automationStatus(ids.brand)).discovery).toMatchObject({ on: false, next: null, last: null });
    await prisma.brand.update({ where: { id: ids.brand }, data: { settings: { continuous: { on: true, calendar: { times: ["09:30"], perWeek: {}, buffers: { proposed: 30, researched: 14, prepared: 7, approved: 3 }, maxPerDay: 2, producePerDay: 0, quietDays: [], zone: "Europe/Rome" } } } } });
    const s = await au.automationStatus(ids.brand, new Date("2026-12-27T19:40:00Z")); expect(s.discovery.next).toBe("2026-12-27T21:00:00.000Z"); expect(s.generation.onItsOwn).toMatchObject({ on: false, piecesStartedPerDay: 0 }); expect(s.spending).toMatchObject({ limitMonthUsd: 0, paidFallback: false });
  });
  it("reads TikTok's search words as TikTok sends them", () => { expect(tk.readTikTok({ list: [{ search_keyword: "ai agents tutorial" }] }).words[0]!.word).toBe("ai agents tutorial"); });
});
