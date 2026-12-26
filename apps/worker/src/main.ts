/**
 * Always-on worker: polls the Postgres job queue. Run it on any Node host (a container, a VPS,
 * Railway/Fly/Render) with the same DATABASE_URL as the web app. Safe to run several copies.
 */
import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { prisma } from "@sm/db";
import { enqueue, ffmpegStatus, logger, processDueJobs, queueStats, registerAllHandlers } from "@sm/core";
import { watchServer } from "./server-watch";

const workerId = `${hostname()}-${process.pid}`;
const POLL_MS = Number(process.env.WORKER_POLL_MS ?? 5000);
const BATCH = Number(process.env.WORKER_BATCH ?? 5);
let stopping = false;

async function heartbeat() {
  await prisma.systemSetting.upsert({ where: { key: `worker.heartbeat.${workerId}` }, create: { key: `worker.heartbeat.${workerId}`, value: { at: new Date().toISOString(), pid: process.pid } }, update: { value: { at: new Date().toISOString(), pid: process.pid } } });
}

/** The scheduler: once an hour the periodic sync (one row per hour however many workers run), and the "last ran" record the health page reads. */
async function schedule(processed: number) {
  await enqueue("periodic_sync", { intervalMinutes: 60 }, { dedupeKey: `periodic_sync:${Math.floor(Date.now() / 3_600_000)}`, runAt: new Date(), once: true });
  const f = await ffmpegStatus(), value = { at: new Date().toISOString(), processed, workerId, ffmpeg: f.ok, ffmpegVersion: f.version };
  await prisma.systemSetting.upsert({ where: { key: "jobs.lastTick" }, create: { key: "jobs.lastTick", value }, update: { value } });
  // Heartbeats of containers replaced long ago are only noise.
  await prisma.systemSetting.deleteMany({ where: { key: { startsWith: "worker.heartbeat." }, updatedAt: { lt: new Date(Date.now() - 24 * 3600_000) } } });
}

async function main() {
  registerAllHandlers();
  await prisma.$queryRaw`SELECT 1`;
  logger.info({ workerId, pollMs: POLL_MS }, "worker started");
  let lastSchedule = 0, since = 0;
  while (!stopping) {
    try {
      if (process.env.ALIVE_FILE) await writeFile(process.env.ALIVE_FILE, String(Date.now())).catch(() => undefined);   // read by the container's health check
      const n = await processDueJobs(workerId, BATCH); since += n;
      if (Date.now() - lastSchedule > 60_000) {
        lastSchedule = Date.now(); await schedule(since); since = 0;
        await heartbeat(); await watchServer();
        logger.debug(await queueStats(), "queue stats");
      }
      if (n === 0) await new Promise((r) => setTimeout(r, POLL_MS));
    } catch (err) {
      logger.error({ err: (err as Error).message }, "worker loop error");
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  }
  await prisma.$disconnect();
  logger.info("worker stopped");
}

for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => (stopping = true));
main().catch((err) => {
  logger.fatal({ err: (err as Error).message }, "worker crashed");
  process.exit(1);
});
