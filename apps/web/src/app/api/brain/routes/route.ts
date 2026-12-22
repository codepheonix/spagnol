import { MODEL_ROLES, autopilotOf, chooseMethod, estimateRoles, generatorStatus, proposals, spending, stockStatus, TIERS } from "@sm/core";
import { prisma } from "@sm/db";
import { apiBrand, apiUser, handle, json } from "@/lib/api";

/**
 * For each job: the models that would be tried in order, what a typical answer would cost, and whether the owner's rules allow it.
 * Also what was really spent (by job, from the cost records) and which ways of making a video can run now. No key is returned.
 */
export const GET = handle(async (req) => {
  const u = await apiUser(), b = await apiBrand(u, new URL(req.url).searchParams.get("brandId") ?? ""), a = autopilotOf(b);
  const [sp, byJob, clips, g, st] = await Promise.all([spending(b.id), prisma.aiUsage.groupBy({ by: ["role", "provider", "model"], where: { brandId: b.id, createdAt: { gte: new Date(Date.now() - 31 * 86_400_000) } }, _sum: { costUsd: true }, _count: true }), prisma.footageClip.count({ where: { brandId: b.id } }), generatorStatus(), stockStatus()]);
  const av = { clips, stockKey: st.some((x) => x.ready && x.id !== "commons"), generators: g.providers.filter((x) => x.enabled && x.hasKey).map((x) => ({ id: x.id, name: x.label })), limitUsd: g.limitUsd, model3d: false, gpuWorker: false };
  const pick = chooseMethod(a.production.tier, av, { clips: 0 }, a.production.method);
  return json({ limitUsd: a.maxSpendUsd, limitDayUsd: a.maxSpendDayUsd, limitPieceUsd: a.maxSpendPieceUsd, spentUsd: sp.month, spentTodayUsd: sp.day, paidFallback: a.paidFallback, roles: await estimateRoles(a, Object.keys(MODEL_ROLES)),
    spentByJob: byJob.map((r) => ({ job: r.role, provider: r.provider, model: r.model, answers: r._count, costUsd: r._sum.costUsd })),
    production: { tier: a.production.tier, tiers: TIERS, chosen: { label: pick.proposal.label, why: pick.why }, methods: proposals(av) } });
});
