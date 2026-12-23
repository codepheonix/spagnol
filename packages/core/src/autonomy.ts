/**
 * Update 010. How far the system may go on its own, account by account, and what it learns afterwards.
 *
 * Four modes per connected account: drafts only, approval for every publication, automatic for the categories the owner
 * named, fully automatic. Whatever the mode, a piece that states the law, a business post with commercial claims and any
 * category the owner restricted wait for a person. A paused account, a stopped Autopilot and the daily limit stop everything.
 * A rehearsal says what would happen to each piece and sends nothing.
 */
import { prisma, type Prisma } from "@sm/db";
import { z } from "zod";
import { AppError } from "./connections";
import { audit } from "./audit";
import { enqueue } from "./queue";
import { getSetting, setSetting } from "./settings";
import { autopilotOf } from "./campaign";
import { clockNow, continuousOf, saveContinuous, armContinuous } from "./continuous";
import { dayIn, FORMS } from "./editorial";

const J = (v: unknown) => JSON.parse(JSON.stringify(v ?? null)) as Prisma.InputJsonValue;
const day = 86_400_000;
export const PUBLISH_MODES = { drafts: "Drafts only", approval: "Approval for every publication", auto_categories: "Automatic for the categories named", full: "Fully automatic within the rules" } as const;
export type PublishMode = keyof typeof PUBLISH_MODES;
/** Always decided by a person, in every mode (Update 010 §13, Update 009 §7). */
export const ALWAYS_HUMAN = ["legal", "business_post"] as const;
export const policySchema = z.object({ mode: z.enum(Object.keys(PUBLISH_MODES) as [PublishMode, ...PublishMode[]]), paused: z.boolean().default(false), maxPerDay: z.number().int().min(0).max(12).default(1), autoCategories: z.array(z.enum(Object.keys(FORMS) as [string, ...string[]])).max(8).default([]) });
export type Policy = z.infer<typeof policySchema>;
export const POLICY_DEFAULT: Policy = { mode: "approval", paused: false, maxPerDay: 1, autoCategories: [] };

async function owned(userId: string, brandId: string) { const b = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId, archivedAt: null } }); if (!b) throw new AppError("Workspace not found.", 404, "not_found"); return b; }
export async function policyOf(socialAccountId: string): Promise<Policy> { const p = await prisma.publishingPolicy.findUnique({ where: { socialAccountId } }); return p ? { mode: p.mode as PublishMode, paused: p.paused, maxPerDay: p.maxPerDay, autoCategories: p.autoCategories } : POLICY_DEFAULT; }
/** Saving a mode that publishes without a person needs a recently entered password, like full autopilot. */
export async function savePolicy(userId: string, socialAccountId: string, input: unknown, opts: { recentAuth?: boolean } = {}) {
  const acc = await prisma.socialAccount.findFirst({ where: { id: socialAccountId, brand: { ownerId: userId } } }); if (!acc) throw new AppError("Account not found.", 404, "not_found");
  const next = policySchema.parse(input), before = await policyOf(acc.id);
  const freer = (m: PublishMode) => (m === "full" ? 3 : m === "auto_categories" ? 2 : m === "approval" ? 1 : 0);
  if (freer(next.mode) > Math.max(1, freer(before.mode)) && !opts.recentAuth) throw new AppError("Enter your password again to let this account publish without your approval.", 403, "recent_auth_required");
  const cats = next.autoCategories.filter((c) => !(ALWAYS_HUMAN as readonly string[]).includes(c));
  const row = await prisma.publishingPolicy.upsert({ where: { socialAccountId: acc.id }, create: { brandId: acc.brandId, socialAccountId: acc.id, ...next, autoCategories: cats }, update: { ...next, autoCategories: cats } });
  await audit({ actorUserId: userId, brandId: acc.brandId, action: "publishing.policy", targetType: "SocialAccount", targetId: acc.id, details: { mode: next.mode, paused: next.paused, maxPerDay: next.maxPerDay } });
  return row;
}
export async function policyBoard(userId: string, brandId: string) {
  await owned(userId, brandId);
  const accounts = await prisma.socialAccount.findMany({ where: { brandId }, orderBy: { provider: "asc" }, select: { id: true, provider: true, displayName: true, status: true } });
  return Promise.all(accounts.map(async (a) => ({ ...a, policy: await policyOf(a.id) })));
}

export interface Piece { category: string; legal: boolean; checksOk: boolean; ready: boolean }
/** The one rule that says what may happen to a finished piece on an account. Used by the real scheduler and by the rehearsal. */
export function publishDecision(o: { policy: Policy; piece: Piece; autopilotStopped: boolean; fullAutopilot: boolean; sentToday: number; canPublish: boolean }): { action: "hold" | "draft" | "wait_for_approval" | "schedule"; why: string } {
  const { policy: p, piece } = o;
  if (o.autopilotStopped) return { action: "hold", why: "Everything is stopped (global pause)." };
  if (p.paused) return { action: "hold", why: "This account is paused." };
  if (!piece.ready) return { action: "hold", why: "The piece is not finished or quality control held it back." };
  if (!o.canPublish) return { action: "draft", why: "This network takes this format only by hand: the files are kept as a draft to post yourself." };
  if (p.mode === "drafts") return { action: "draft", why: "This account takes drafts only." };
  if (piece.legal) return { action: "wait_for_approval", why: "It states the law: a person always decides." };
  if ((ALWAYS_HUMAN as readonly string[]).includes(piece.category)) return { action: "wait_for_approval", why: "A business post can carry commercial claims: a person always decides." };
  if (!piece.checksOk) return { action: "wait_for_approval", why: "A check is still open." };
  if (p.mode === "approval") return { action: "wait_for_approval", why: "This account asks for approval every time." };
  if (!o.fullAutopilot) return { action: "wait_for_approval", why: "Full autopilot is not switched on for this workspace." };
  if (p.mode === "auto_categories" && !p.autoCategories.includes(piece.category)) return { action: "wait_for_approval", why: `"${piece.category}" is not one of the categories this account publishes on its own.` };
  if (o.sentToday >= p.maxPerDay) return { action: "hold", why: `This account already has ${o.sentToday} publication${o.sentToday === 1 ? "" : "s"} that day (limit ${p.maxPerDay}).` };
  return { action: "schedule", why: p.mode === "full" ? "Fully automatic, and every check passed." : `"${piece.category}" is a category this account publishes on its own, and every check passed.` };
}
/** What the scheduler needs to know about one campaign item. */
export async function publishPieceOf(item: { campaignId: string; status: string; qc: unknown }): Promise<Piece> {
  const brief = await prisma.editorialBrief.findFirst({ where: { campaignId: item.campaignId }, select: { form: true } }), qc = (item.qc ?? {}) as { legal?: { needed?: boolean }; checks?: Array<{ ok?: boolean | null }> };
  return { category: brief?.form ?? "other", legal: Boolean(qc.legal?.needed), checksOk: (qc.checks ?? []).every((k) => k.ok !== false), ready: item.status === "ready" || item.status === "approved" };
}
/** How many publications an account has on one calendar day (scheduled or sent). */
export async function sentThatDay(socialAccountId: string, at: Date, zone: string): Promise<number> {
  const key = dayIn(at, zone), around = await prisma.postTarget.findMany({ where: { socialAccountId, post: { scheduledAt: { gte: new Date(at.getTime() - 2 * day), lte: new Date(at.getTime() + 2 * day) } }, status: { notIn: ["failed_permanent", "canceled"] } }, select: { post: { select: { scheduledAt: true } } } });
  return around.filter((t) => t.post.scheduledAt && dayIn(t.post.scheduledAt, zone) === key).length;
}

// ---------- rehearsal ----------
/** Goes through the calendar and says, for every place with a piece, what would happen and why. Nothing is sent, scheduled or changed. */
export async function rehearsePublishing(userId: string, brandId: string, o: { now?: Date } = {}) {
  const brand = await owned(userId, brandId), a = autopilotOf(brand), c = continuousOf(brand), { now, simulated } = o.now ? { now: o.now, simulated: true } : await clockNow();
  const { capabilityMatrix } = await import("./agents"), routes = await capabilityMatrix(brandId), accounts = await prisma.socialAccount.findMany({ where: { brandId } });
  const entries = await prisma.calendarEntry.findMany({ where: { brandId, at: { gt: now }, status: "filled" }, orderBy: { at: "asc" }, take: 120, include: { brief: true } }), rows: Array<Record<string, unknown>> = [], count = new Map<string, number>();
  for (const e of entries) {
    const b = e.brief; if (!b) continue;
    const item = b.campaignId ? await prisma.campaignItem.findFirst({ where: { campaignId: b.campaignId, language: e.language }, orderBy: { index: "asc" } }) : null;
    const provider = e.platform === "x" ? "x" : e.platform, account = accounts.find((x) => x.provider === provider && x.status === "connected") ?? null;
    const base = { at: e.at.toISOString(), localDay: dayIn(e.at, c.calendar.zone), platform: e.platform, language: e.language, brief: b.title, category: b.form, level: b.level };
    if (!item) { rows.push({ ...base, action: "nothing_yet", why: b.status === "researched" ? "Researched, not produced yet." : `The brief is ${b.status}.`, account: account?.displayName ?? null }); continue; }
    if (!account) { rows.push({ ...base, action: "hold", why: `No ${e.platform} account is connected to this workspace.`, account: null }); continue; }
    const policy = await policyOf(account.id), piece = await publishPieceOf(item), k = `${account.id}|${dayIn(e.at, c.calendar.zone)}`, sent = (count.get(k) ?? 0) + await sentThatDay(account.id, e.at, c.calendar.zone);
    const d = publishDecision({ policy, piece, autopilotStopped: a.paused, fullAutopilot: a.mode === "full" && Boolean(a.fullSince), sentToday: sent, canPublish: routes.find((r) => r.platform === item.platform && r.format === item.format)?.route === "publish" });
    if (d.action === "schedule") count.set(k, (count.get(k) ?? 0) + 1);
    rows.push({ ...base, ...d, account: account.displayName, mode: policy.mode, itemStatus: item.status });
  }
  const report = { rehearsal: true, sent: 0, rows, note: "A rehearsal: nothing was sent to any network and nothing was scheduled." };
  const key = `${dayIn(now, c.calendar.zone)}#${Date.now().toString(36)}`;
  await prisma.editorialRun.create({ data: { brandId, kind: "rehearsal", dayKey: key, at: now, simulated, status: "done", report: J(report), finishedAt: new Date() } });
  await audit({ actorUserId: userId, brandId, action: "publishing.rehearsal", targetType: "Brand", targetId: brandId, details: { places: rows.length } });
  return report;
}

// ---------- following production ----------
/** Briefs follow their pieces: approved, scheduled, published, or held (then the calendar place is freed for another subject). */
export async function syncBriefs(brandId: string): Promise<{ changed: number; freed: number }> {
  let changed = 0, freed = 0;
  for (const b of await prisma.editorialBrief.findMany({ where: { brandId, campaignId: { not: null }, status: { in: ["prepared", "approved", "scheduled"] } } })) {
    const camp = await prisma.campaign.findUnique({ where: { id: b.campaignId! }, include: { items: true } }); if (!camp) continue;
    const st = camp.items.map((i) => i.status), live = st.filter((s) => !["rejected", "held"].includes(s));
    let next = b.status, why: string | null = null;
    if (["failed", "stopped", "cancelled"].includes(camp.status) || (st.length > 0 && live.length === 0)) { next = "held"; why = camp.items.find((i) => i.error)?.error?.slice(0, 300) ?? camp.items.find((i) => i.rejectReason)?.rejectReason?.slice(0, 300) ?? (camp.error ?? `The campaign ${camp.status}.`).slice(0, 300); }
    else if (live.length && live.every((s) => s === "scheduled")) {
      const posts = await prisma.postTarget.findMany({ where: { postId: { in: camp.items.flatMap((i) => (i.postId ? [i.postId] : [])) } }, select: { status: true, remotePostId: true } });
      next = posts.length && posts.every((p) => p.status === "published" && p.remotePostId) ? "published" : "scheduled";
    } else if (live.length && live.every((s) => s === "approved" || s === "scheduled")) next = "approved";
    if (next === b.status) continue;
    await prisma.editorialBrief.update({ where: { id: b.id }, data: { status: next, holdReason: why } }); changed++;
    if (next === "held") freed += (await prisma.calendarEntry.updateMany({ where: { brandId, briefId: b.id }, data: { briefId: null, status: "open", note: `The piece planned here was held back: ${why ?? ""}`.slice(0, 300) } })).count;
  }
  return { changed, freed };
}

// ---------- learning ----------
export const CHECKPOINTS = { "24h": day, "72h": 3 * day, "7d": 7 * day, "30d": 30 * day } as const;
/** For every published piece, at each checkpoint that has passed, stores the figures the network gave by then. A figure it did not give is left out. */
export async function collectPerformance(brandId: string, now = new Date()): Promise<number> {
  let made = 0;
  for (const b of await prisma.editorialBrief.findMany({ where: { brandId, campaignId: { not: null }, status: { in: ["scheduled", "published"] } } })) {
    for (const item of await prisma.campaignItem.findMany({ where: { campaignId: b.campaignId!, postId: { not: null } } })) {
      for (const t of await prisma.postTarget.findMany({ where: { postId: item.postId!, status: "published", remotePostId: { not: null }, publishedAt: { not: null } } })) {
        for (const [cp, ms] of Object.entries(CHECKPOINTS)) {
          const due = new Date(t.publishedAt!.getTime() + ms); if (due > now || await prisma.performanceReview.findFirst({ where: { postTargetId: t.id, checkpoint: cp, test: false } })) continue;
          const rows = await prisma.analyticsMetric.findMany({ where: { brandId, socialAccountId: t.socialAccountId, scope: "post", subjectId: t.remotePostId!, fetchedAt: { lte: new Date(due.getTime() + day) } }, orderBy: { fetchedAt: "desc" }, take: 60 });
          const metrics: Record<string, number> = {}, sources = new Set<string>(); for (const r of rows) if (r.value !== null && !(r.metric in metrics)) { metrics[r.metric] = r.value; sources.add(r.source); }
          if (!Object.keys(metrics).length) continue;   // nothing was read from the network: no review is invented
          await prisma.performanceReview.create({ data: { brandId, briefId: b.id, postTargetId: t.id, platform: item.platform, language: item.language, checkpoint: cp, metrics: J(metrics), source: [...sources].join(", ").slice(0, 200) } }); made++;
        }
      }
    }
  }
  return made;
}
/** Test figures, to try the learning before anything is published. Refused in production; every row is marked as a test and never changes a setting. */
export async function addTestPerformance(userId: string, brandId: string, rows: Array<{ briefId: string; platform: string; language: string; checkpoint: keyof typeof CHECKPOINTS; views: number }>) {
  await owned(userId, brandId); if ((await getSetting<string>("env.name")) === "production") throw new AppError("Test figures cannot be entered in production.", 403, "test_only");
  for (const r of rows.slice(0, 60)) { if (!(await prisma.editorialBrief.findFirst({ where: { id: r.briefId, brandId } }))) continue; await prisma.performanceReview.create({ data: { brandId, briefId: r.briefId, platform: r.platform, language: r.language, checkpoint: r.checkpoint, metrics: { views: Math.max(0, Math.round(r.views)) }, source: "TEST DATA entered by hand, not from any network", test: true } }); }
  return prisma.performanceReview.count({ where: { brandId, test: true } });
}

// ---------- the mission and the test clock ----------
/** The owner's one sentence. It is stored, continuous operation is switched on, and the first cycles are queued. Nothing else is supplied. */
export async function startMission(userId: string, brandId: string, mission: string) {
  const brand = await owned(userId, brandId), text = mission.trim(); if (text.length < 20) throw new AppError("Say in a sentence what this channel is for.", 422, "mission_short");
  const c = continuousOf(brand), langs = /\bbilingual|italian and english|english and italian\b/i.test(text) ? ["en", "it"] : null;
  await saveContinuous(userId, brandId, { ...c, on: true, mission: text.slice(0, 600) });
  if (langs) { const fresh = await prisma.brand.findUniqueOrThrow({ where: { id: brandId } }), s = (fresh.settings ?? {}) as Record<string, unknown>; await prisma.brand.update({ where: { id: brandId }, data: { settings: J({ ...s, autopilot: { ...((s.autopilot ?? {}) as object), languages: langs } }) } }); }
  await audit({ actorUserId: userId, brandId, action: "continuous.mission", targetType: "Brand", targetId: brandId, details: { characters: text.length } });
  const { now } = await clockNow(); return { on: true, queued: await armContinuous(now) };
}
/** Test installations only: moves the test clock forward and queues whatever falls due. The jobs then run through the real queue; every record they write is marked simulated. */
export async function advanceTestClock(userId: string, brandId: string, hours: number) {
  await owned(userId, brandId); const env = await getSetting<string>("env.name"); if (!env || env === "production") throw new AppError("The test clock exists only on a test installation.", 403, "test_only");
  const { now } = await clockNow(), next = new Date(now.getTime() + Math.max(1, Math.min(24 * 14, Math.round(hours))) * 3600_000);
  await setSetting("test.clock", next.toISOString());
  const queued = await armContinuous(next); await enqueue("continuous_follow", { brandId }, { dedupeKey: `continuous_follow:${brandId}:${next.toISOString().slice(0, 13)}`, brandId, maxAttempts: 2 });
  await audit({ actorUserId: userId, brandId, action: "test.clock", targetType: "Brand", targetId: brandId, details: { to: next.toISOString() } });
  return { clock: next.toISOString(), queued };
}
export async function clearTestClock(userId: string, brandId: string) { await owned(userId, brandId); await setSetting("test.clock", null); return { clock: null }; }

export async function lastRehearsal(brandId: string) { return prisma.editorialRun.findFirst({ where: { brandId, kind: "rehearsal" }, orderBy: { createdAt: "desc" } }); }
export async function performanceRows(brandId: string, take = 40) { return prisma.performanceReview.findMany({ where: { brandId }, orderBy: { createdAt: "desc" }, take }); }
/** The owner asks for the director's day now, without waiting for the schedule. It goes through the same queue. */
export async function runDayNow(userId: string, brandId: string) {
  await owned(userId, brandId); const stamp = Date.now().toString(36);
  await enqueue("editorial_daily", { brandId }, { dedupeKey: `editorial_manual:${brandId}:${stamp}`, brandId, maxAttempts: 2 });
  await audit({ actorUserId: userId, brandId, action: "editorial.run_now", targetType: "Brand", targetId: brandId });
  return { queued: true };
}
