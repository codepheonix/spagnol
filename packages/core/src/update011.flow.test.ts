import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@sm/db";
import { likeRejected, type LookReport } from "./creative";

const dbOk = await prisma.$queryRaw`select 1`.then(() => true).catch(() => false), run = Date.now().toString(36);
const look = (px: number, still: number): LookReport => ({ measured: { wordsRead: 300, medianWordPx: px, tenthPercentileWordPx: 14, smallWordShare: 0.4, longestStillSeconds: still, emptyShare: 0.5, longestSilenceSeconds: 0 } }) as LookReport;

describe.skipIf(!dbOk)("Update 011: what an owner rejected for its look counts in all of that owner's workspaces", () => {
  let owner = "", other = "", a = "", b = "", c = "";
  beforeAll(async () => {
    owner = (await prisma.user.create({ data: { email: `u11-${run}@test.local`, passwordHash: "x" } })).id; other = (await prisma.user.create({ data: { email: `u11o-${run}@test.local`, passwordHash: "x" } })).id;
    a = (await prisma.brand.create({ data: { ownerId: owner, name: "U11 A", slug: `u11a-${run}` } })).id; b = (await prisma.brand.create({ data: { ownerId: owner, name: "U11 B", slug: `u11b-${run}` } })).id; c = (await prisma.brand.create({ data: { ownerId: other, name: "U11 C", slug: `u11c-${run}` } })).id;
    await prisma.brainMemory.create({ data: { brandId: a, kind: "rejected", text: "Too small to read on a phone: the desktop in a portrait frame", data: { reason: "unreadable", format: "video_tutorial", look: { medianWordPx: 23, longestStillSeconds: 29 } } } });
    await prisma.brainMemory.create({ data: { brandId: a, kind: "rejected", text: "Contains something untrue", data: { reason: "fabricated", look: { medianWordPx: 40, longestStillSeconds: 2 } } } });
  });
  afterAll(async () => { await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } }); await prisma.$disconnect(); });

  it("stops a video in another workspace of the same owner that measures the same", async () => {
    expect(await likeRejected(b, look(24, 3))).toMatch(/24 px[\s\S]*23 px[\s\S]*same fault/);
    expect(await likeRejected(b, look(33, 26))).toMatch(/stands still for 26 s/);
  });
  it("passes a video that measures clearly better, and ignores rejections that were not about the look", async () => {
    expect(await likeRejected(b, look(33, 3))).toBeNull();
  });
  it("never reads another owner's rejections", async () => { expect(await likeRejected(c, look(18, 29))).toBeNull(); });
});
