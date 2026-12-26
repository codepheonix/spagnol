import { randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@sm/db";
import { claimJobs, publishingHold, queueStats, setPublishingHold } from "./queue";
import { disconnectBrightBean, syncBrightBeanAccounts } from "./brightbean";
import { encryptJson } from "@sm/security";
import { publishTargetJob } from "./posts";
import { getSecretSetting, setSecretSetting } from "./settings";
import { problems } from "../../../apps/worker/src/server-watch";

const dbOk = await prisma.$queryRaw`select 1`.then(() => true).catch(() => false), run = Date.now().toString(36);

describe.skipIf(!dbOk)("Update 016: moving to another server (database)", () => {
  let owner = "", brand = "", account = "", before: Awaited<ReturnType<typeof publishingHold>> = null;
  const target = async (scheduledAt: Date) => { const p = await prisma.post.create({ data: { brandId: brand, status: "scheduled", body: "Test", scheduledAt, targets: { create: { socialAccountId: account, status: "queued" } } }, include: { targets: true } }); return p.targets[0]!.id; };
  beforeAll(async () => {
    before = await publishingHold();
    owner = (await prisma.user.create({ data: { email: `u16-${run}@test.local`, passwordHash: "x" } })).id;
    brand = (await prisma.brand.create({ data: { ownerId: owner, name: "U16", slug: `u16-${run}` } })).id;
    account = (await prisma.socialAccount.create({ data: { brandId: brand, provider: "telegram", externalAccountId: `tg16-${run}`, displayName: "Test", status: "connected" } })).id;
  });
  afterEach(async () => { await setPublishingHold(Boolean(before), before?.why); });
  afterAll(async () => { await prisma.job.deleteMany({ where: { brandId: brand } }); await prisma.systemSetting.deleteMany({ where: { key: `u16.${run}` } }); await prisma.user.deleteMany({ where: { id: owner } }); await prisma.$disconnect(); });

  it("keeps public jobs in the queue while publishing is on hold, and other work goes on", async () => {
    await setPublishingHold(true, "Moving server");
    const at = new Date(0), pub = await prisma.job.create({ data: { type: "publish_target", payload: {}, brandId: brand, runAt: at, priority: 1000 } }), other = await prisma.job.create({ data: { type: `u16_${run}`, payload: {}, brandId: brand, runAt: at, priority: 1000 } });
    const behind = (await queueStats()).oldestDueAt?.getTime(); await prisma.job.delete({ where: { id: other.id } });
    expect(behind).toBe(0); expect((await queueStats()).oldestDueAt?.getTime()).not.toBe(0);   // a held post is not a queue that fell behind
    await prisma.job.create({ data: { id: other.id, type: `u16_${run}`, payload: {}, brandId: brand, runAt: at, priority: 1000 } });
    const got = (await claimJobs("u16", 1)).map((j) => j.id);
    expect(got).toEqual([other.id]); expect((await prisma.job.findUniqueOrThrow({ where: { id: pub.id } })).status).toBe("queued");
    await setPublishingHold(false);
    expect((await claimJobs("u16", 1)).map((j) => j.id)).toEqual([pub.id]);
  });
  it("does not send a post whose time passed while the app was down: it waits for the owner", async () => {
    const id = await target(new Date(Date.now() - 3 * 86400_000));
    expect(await publishTargetJob(id)).toEqual({ held: "missed_time" });
    const t = await prisma.postTarget.findUniqueOrThrow({ where: { id } }); expect(t.status).toBe("blocked"); expect(t.lastError).toMatch(/passed while the app was not running/); expect(t.publishedAt).toBeNull();
    expect(await prisma.publishAttempt.count({ where: { postTargetId: id } })).toBe(0);
  });
  it("asks to reconnect a connection locked with the old server's key, and can still disconnect it", async () => {
    const old = process.env.TOKEN_ENCRYPTION_KEY; process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    const e = encryptJson({ kind: "oauth", accessToken: "a", refreshToken: "r" });
    await prisma.brightBeanConnection.create({ data: { brandId: brand, method: "oauth", connectedById: owner, ciphertext: e.ciphertext, iv: e.iv, authTag: e.authTag, keyVersion: e.keyVersion, permissions: [], status: "operational" } });
    try {
      delete process.env.TOKEN_ENCRYPTION_KEY;
      await expect(syncBrightBeanAccounts(owner, brand)).rejects.toThrow(/previous server/);
      expect((await prisma.brightBeanConnection.findUniqueOrThrow({ where: { brandId: brand } })).status).toBe("needs_reconnect");
      await disconnectBrightBean(owner, brand);
    } finally { if (old) process.env.TOKEN_ENCRYPTION_KEY = old; }
  });
  it("treats a setting locked with a key this server lacks as not entered, and keeps the locked record", async () => {
    const key = `u16.${run}`, old = process.env.TOKEN_ENCRYPTION_KEY, had = process.env.TOKEN_ENCRYPTION_KEY_VERSION;
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64"); await setSecretSetting(key, "one");
    try {
      delete process.env.TOKEN_ENCRYPTION_KEY; process.env.TOKEN_ENCRYPTION_KEY_V2 = randomBytes(32).toString("base64"); process.env.TOKEN_ENCRYPTION_KEY_VERSION = "2";
      const row = await prisma.systemSetting.findUniqueOrThrow({ where: { key } });
      expect(await getSecretSetting(key)).toBeNull(); expect((await prisma.systemSetting.findUniqueOrThrow({ where: { key } })).value).toEqual(row.value);
      await setSecretSetting(key, "two"); expect(await getSecretSetting(key)).toBe("two");
    } finally { delete process.env.TOKEN_ENCRYPTION_KEY_V2; if (had) process.env.TOKEN_ENCRYPTION_KEY_VERSION = had; else delete process.env.TOKEN_ENCRYPTION_KEY_VERSION; if (old) process.env.TOKEN_ENCRYPTION_KEY = old; }
  });
});

describe("Update 016: what the server reports", () => {
  const fine = { at: "", diskUsedPct: 40, memUsedPct: 60, load1: 0.2, cpus: 2, containers: { web: "healthy", jobs: "healthy" }, certDaysLeft: 60, backupHours: 5, release: "x" };
  it("says nothing when all is well and names each problem", () => {
    expect(problems(fine)).toEqual([]);
    expect(problems({ ...fine, diskUsedPct: 91, containers: { web: "healthy", render: "unhealthy" }, certDaysLeft: 6, backupHours: 50 }).map((p) => p.id)).toEqual(["disk", "c-render", "cert", "backup"]);
    expect(problems({ ...fine, certDaysLeft: null, backupHours: null })).toEqual([]);
  });
});
