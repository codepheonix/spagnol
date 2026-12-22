import { prisma } from "@sm/db";
import { nextAvailableSlot, zoneOffsetMinutes } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { ApprovalCard, type AccountOption, type VariantView } from "@/components/Studio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Approval Centre" };

export default async function ApprovalsPage() {
  const user = await requireUser();
  const brand = await requireBrand(user);
  const tz = brand.timezone;
  const [variants, accounts] = await Promise.all([
    prisma.videoVariant.findMany({ where: { brandId: brand.id, status: { notIn: ["cancelled"] } }, orderBy: [{ createdAt: "desc" }, { index: "asc" }], take: 30, include: { project: { select: { prompt: true, aiModel: true, options: true } } } }),
    prisma.socialAccount.findMany({ where: { brandId: brand.id, status: { not: "disconnected" } }, orderBy: { provider: "asc" } }),
  ]);
  const placed = (v: { footage: unknown }) => Object.entries((v.footage as { placed?: Record<string, { clipId: string; why: string }> } | null)?.placed ?? {});
  const clips = new Map((await prisma.footageClip.findMany({ where: { brandId: brand.id, id: { in: variants.flatMap((v) => placed(v).map(([, f]) => f.clipId)) } } })).map((c) => [c.id, c]));
  const toLocal = (d: Date) => new Date(d.getTime() + zoneOffsetMinutes(d, tz) * 60_000).toISOString().slice(0, 16);
  const fallback = new Date(Date.now() + 24 * 3600_000);
  const view = (v: (typeof variants)[number]): VariantView => {
    const o = v.project.options as { language?: string; format?: string; durationSec?: number };
    const times = (v.suggestedTimes ?? []) as VariantView["suggestedTimes"];
    const next = nextAvailableSlot(times.map((t) => ({ weekday: t.weekday, time: t.time, timezone: tz })), new Date(Date.now() + 30 * 60_000), new Set());
    return {
      id: v.id, projectId: v.projectId, index: v.index, status: v.status, hook: v.hook, angle: v.angle, script: v.script,
      scenes: v.scenes as VariantView["scenes"], cta: v.cta, ctaSub: v.ctaSub, captions: v.captions as VariantView["captions"], hashtags: v.hashtags,
      mediaId: v.mediaId, thumbnailMediaId: v.thumbnailMediaId, qc: v.qc as VariantView["qc"], error: v.error, suggestedTimes: times,
      defaultLocal: toLocal(next ?? fallback), dryRun: v.dryRun, filmed: v.storyboard !== null, scheduledFor: v.scheduledFor?.toISOString() ?? null, postIds: v.postIds,
      footage: placed(v).flatMap(([i, f]) => { const c = clips.get(f.clipId); return [{ scene: Number(i) + 1, shows: c?.shows ?? "a clip no longer in the library", why: f.why, licence: c?.licence ?? "", author: c?.author ?? null, sourceUrl: c?.sourceUrl ?? null, generated: c?.source === "generated" }]; }),
      prompt: v.project.prompt, aiModel: v.project.aiModel, renderMs: v.renderMs, language: o.language ?? "it", format: o.format ?? "9:16", durationSec: o.durationSec ?? 30,
    };
  };
  const options: AccountOption[] = accounts.map((a) => ({ id: a.id, provider: a.provider, label: `${a.provider}: ${a.username ? `@${a.username}` : a.displayName}${a.status !== "connected" ? ` (${a.status})` : ""}` }));
  const waiting = variants.filter((v) => v.status === "awaiting_approval");
  const rest = variants.filter((v) => v.status !== "awaiting_approval");
  return (
    <main className="page">
      <h1>Approval Centre — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 680 }}>Watch each video, edit the captions, choose accounts and a time. Approving schedules one post per account; they publish by themselves at that time. Rejecting or rendering again costs nothing.</p>
      <h2>Waiting for your approval ({waiting.length})</h2>
      {!waiting.length && <p className="muted">Nothing is waiting. Make videos in the <a href="/studio">AI Video Studio</a>.</p>}
      <div style={{ display: "grid", gap: 16 }}>{waiting.map((v) => <ApprovalCard key={v.id} v={view(v)} accounts={options} timezone={tz} />)}</div>
      {rest.length > 0 && <h2 style={{ marginTop: 32 }}>Earlier</h2>}
      <div style={{ display: "grid", gap: 16 }}>{rest.map((v) => <ApprovalCard key={v.id} v={view(v)} accounts={options} timezone={tz} />)}</div>
    </main>
  );
}
