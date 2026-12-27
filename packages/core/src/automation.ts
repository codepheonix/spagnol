/**
 * What runs without anybody (Update 018 §8): read from records, never assumed. "Assisted" means that Claude or ChatGPT writes and must be
 * open in a chat; "on its own" means that the server asks the configured provider itself.
 */
import { prisma } from "@sm/db";
import { CYCLES, continuousOf } from "./continuous";
import { autopilotOf } from "./campaign";
import { geminiSettings } from "./gemini";
import { getSetting } from "./settings";
import { publishingHold } from "./queue";
import { chainFor, freeModel, spending } from "./routing";

const BUCKETS = [["3h", "every3h", "every 3 hours"], ["6h", "every6h", "every 6 hours"], ["12h", "every12h", "every 12 hours"]] as const;
/** The hourly job starts a cycle at its first run after the cycle's time began, so a cycle begins up to one hour after the time given. */
export const nextCycle = (cycle: keyof typeof CYCLES, now: Date) => new Date((Math.floor(now.getTime() / CYCLES[cycle]) + 1) * CYCLES[cycle]);

export async function automationStatus(brandId: string, now = new Date()) {
  const brand = await prisma.brand.findUniqueOrThrow({ where: { id: brandId } }), c = continuousOf(brand), a = autopilotOf(brand);
  const [tick, hourly, last, plan, gem, chain, spent, hold, watched, worker, runs] = await Promise.all([
    getSetting<{ at?: string }>("jobs.lastTick"), prisma.job.findFirst({ where: { type: "periodic_sync", status: "queued" }, orderBy: { runAt: "asc" }, select: { runAt: true } }),
    prisma.discoveryRun.findFirst({ where: { brandId, simulated: false }, orderBy: { startedAt: "desc" } }), prisma.editorialRun.findFirst({ where: { brandId, kind: "daily", simulated: false }, orderBy: { createdAt: "desc" }, select: { createdAt: true, status: true } }),
    geminiSettings(), chainFor("writing", a), spending(brandId), publishingHold(), prisma.aiUsage.count({ where: { brandId, role: "video_understanding", createdAt: { gte: new Date(now.getTime() - 86_400_000) } } }),
    prisma.creativeWorker.findFirst({ where: { ownerId: brand.ownerId, revokedAt: null }, orderBy: { lastSeenAt: "desc" }, select: { name: true, lastSeenAt: true } }),
    prisma.discoveryRun.findMany({ where: { brandId, simulated: false, startedAt: { gte: new Date(now.getTime() - 86_400_000) } }, orderBy: { startedAt: "desc" }, take: 60, select: { provider: true, status: true, found: true, added: true, startedAt: true, trigger: true } }),
  ]);
  const age = tick?.at ? Math.round((now.getTime() - new Date(tick.at).getTime()) / 1000) : null, usable = chain.filter((x) => x.provider === "local" || freeModel(x) || a.maxSpendUsd > 0);
  const cycles = BUCKETS.map(([id, k, label]) => ({ cycle: label, sources: c[k], next: c.on ? nextCycle(id, now).toISOString() : null })).filter((x) => x.sources.length);
  const latest = new Map<string, (typeof runs)[number]>(); for (const r of runs) if (!latest.has(r.provider)) latest.set(r.provider, r);
  return {
    scheduler: { running: age !== null && age < 300, secondsSinceLastBeat: age, nextHourlyRun: hourly?.runAt.toISOString() ?? null, where: "the app's own server" },
    videoMaker: { name: worker?.name ?? null, running: Boolean(worker?.lastSeenAt && now.getTime() - worker.lastSeenAt.getTime() < 300_000), lastSeen: worker?.lastSeenAt?.toISOString() ?? null },
    discovery: { on: c.on, next: cycles.map((x) => x.next).filter((x): x is string => x !== null).sort()[0] ?? null, cycles, last: last ? { source: last.provider, at: last.startedAt.toISOString(), status: last.status, found: last.found } : null, lastDay: [...latest.values()].map((r) => ({ source: r.provider, at: r.startedAt.toISOString(), status: r.status, found: r.found, added: r.added, by: r.trigger })) },
    generation: {
      onItsOwn: { possible: usable.length > 0, on: c.on && c.calendar.producePerDay > 0 && !a.paused, piecesStartedPerDay: c.on ? c.calendar.producePerDay : 0, writer: usable[0] ? { provider: usable[0].provider, model: usable[0].model, costsNothing: usable[0].provider === "local" || freeModel(usable[0]) } : null, thenTries: usable.slice(1).map((x) => ({ provider: x.provider, model: x.model })), lastPlanningDay: plan ? { at: plan.createdAt.toISOString(), status: plan.status } : null },
      assisted: { what: "Claude or ChatGPT writes in a chat and hands the text in. It needs that chat to be open; the videos are still made by the server." },
      watchingVideos: { model: gem?.model ?? null, watchedLastDay: watched },
    },
    spending: { limitMonthUsd: a.maxSpendUsd, limitDayUsd: a.maxSpendDayUsd ?? 0, spentMonthUsd: spent.month, spentTodayUsd: spent.day, paidFallback: Boolean(a.paidFallback) },
    publishing: { onHold: hold !== null, why: hold?.why ?? null, needsApproval: true },
    readAt: now.toISOString(),
  };
}
