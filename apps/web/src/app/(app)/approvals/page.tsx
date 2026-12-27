import { prisma } from "@sm/db";
import { AGENTS, FORMATS, REJECT_REASONS, capabilityMatrix, destinationRefused, nextAvailableSlot, postText, zoneOffsetMinutes, type AgentPlatform, type FormatId } from "@sm/core";
import { ApproveAll, ItemDecision } from "@/components/Autopilot";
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
  // Every finished piece of every campaign, with the account it belongs to and a proposed time: one place to approve everything.
  const [pieces, routes] = await Promise.all([prisma.campaignItem.findMany({ where: { brandId: brand.id, status: "ready" }, orderBy: [{ createdAt: "desc" }, { index: "asc" }], take: 40 }), capabilityMatrix(brand.id)]);
  const media = new Map((await prisma.mediaAsset.findMany({ where: { id: { in: pieces.flatMap((p) => p.mediaIds) }, status: "ready" }, select: { id: true, mimeType: true } })).map((m) => [m.id, m.mimeType]));
  const live = accounts.filter((a) => a.status === "connected"), kind = (a: (typeof accounts)[number]) => a.provider === "linkedin" ? (a.accountType === "organization" ? `LinkedIn page ${a.displayName}` : `LinkedIn ${a.displayName}, personal${live.filter((x) => x.provider === "linkedin" && x.accountType !== "organization").length > 1 ? ` (via ${a.backend})` : ""}`) : `${a.provider[0]!.toUpperCase()}${a.provider.slice(1)} ${a.username ? `@${a.username}` : a.displayName}`;
  const used = new Map<string, number>(), slotAt = (accountId: string) => { const n = used.get(accountId) ?? 0; used.set(accountId, n + 1); const day = new Date(Date.now() + (Math.floor(n / 2) + 1) * 86_400_000), at = new Date(`${day.toISOString().slice(0, 10)}T${n % 2 ? "18:30" : "09:30"}:00Z`); return toLocal(new Date(at.getTime() - zoneOffsetMinutes(at, tz) * 60_000)); };
  const ready = pieces.map((p) => { const route = routes.find((r) => r.platform === p.platform && r.format === p.format), own = live.filter((a) => a.provider === AGENTS[p.platform as AgentPlatform]?.provider && !destinationRefused(p, a)).sort((a, b) => { const can = (x: typeof a) => ((x.metadata as { capabilities?: Record<string, string> } | null)?.capabilities?.[FORMATS[p.format as FormatId]?.needs ?? ""] === "supported" ? 0 : 1); return can(a) - can(b) || Number(a.backend !== "brightbean") - Number(b.backend !== "brightbean"); }), first = own[0];
    return { p, route, own, when: first ? slotAt(first.id) : "", video: p.mediaIds.find((m) => media.get(m)?.startsWith("video/")), pdf: p.mediaIds.find((m) => media.get(m) === "application/pdf"), images: p.mediaIds.filter((m) => media.get(m)?.startsWith("image/")), text: p.content ? postText(p.format as FormatId, p.content) : "", dest: (p.brief as { destination?: string; subject?: string } | null) }; });
  const all = ready.filter((r) => r.route?.route === "publish" && r.own[0]).map((r) => ({ id: r.p.id, accountId: r.own[0]!.id, when: r.when, label: `${r.p.platform} ${r.p.language}` }));
  const waiting = variants.filter((v) => v.status === "awaiting_approval");
  const rest = variants.filter((v) => v.status !== "awaiting_approval");
  return (
    <main className="page">
      <h1>Approval Centre — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 680 }}>Watch each video, edit the captions, choose accounts and a time. Approving schedules one post per account; they publish by themselves at that time. Rejecting or rendering again costs nothing.</p>
      <h2>Ready to approve ({ready.length})</h2>
      <p className="small muted" style={{ maxWidth: 760 }}>Every finished piece, each with the account it was written for and a proposed time. Approving puts it in the queue for that account. While publishing is on hold (Publish page) nothing goes out.</p>
      <ApproveAll rows={all} zone={tz} />
      <div style={{ display: "grid", gap: 16, marginTop: 12 }}>{ready.map((r) => (
        <article className="card" key={r.p.id}>
          <h3 style={{ margin: "0 0 4px" }}>{r.p.platform === "linkedin" ? (r.dest?.destination === "company" ? "LinkedIn, company page" : "LinkedIn, your profile") : `${r.p.platform[0]!.toUpperCase()}${r.p.platform.slice(1)}`} · {r.p.language.toUpperCase()} · {FORMATS[r.p.format as FormatId]?.label ?? r.p.format}</h3>
          <p className="small muted" style={{ marginTop: 0 }}>{r.dest?.subject} · <a href={`/autopilot/${r.p.campaignId}`}>open the whole campaign</a></p>
          <div className="row" style={{ gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
            {r.video && <video src={`/api/media/${r.video}`} controls playsInline preload="metadata" style={{ width: 240, aspectRatio: "9 / 16", borderRadius: 12, background: "#000" }} />}
            {!r.video && r.images[0] && <img src={`/api/media/${r.images[0]}`} alt="First page" style={{ width: 240, borderRadius: 12 }} />}
            <div style={{ flex: "1 1 320px", whiteSpace: "pre-wrap", maxHeight: 260, overflow: "auto" }} className="small">{r.text}</div>
          </div>
          {r.pdf && <p className="small"><a href={`/api/media/${r.pdf}`} target="_blank" rel="noreferrer">Open the PDF carousel</a></p>}
          <ItemDecision id={r.p.id} status={r.p.status} zone={tz} defaultWhen={r.when} reasons={Object.entries(REJECT_REASONS)} canPublish={r.route?.route === "publish"} why={r.route?.why ?? "Prepared as files to post by hand."} accounts={r.own.map((a) => [a.id, kind(a)])} />
        </article>))}</div>

      <h2 style={{ marginTop: 32 }}>Videos from the AI Video Studio ({waiting.length})</h2>
      {!waiting.length && <p className="muted">Nothing is waiting. Make videos in the <a href="/studio">AI Video Studio</a>.</p>}
      <div style={{ display: "grid", gap: 16 }}>{waiting.map((v) => <ApprovalCard key={v.id} v={view(v)} accounts={options} timezone={tz} />)}</div>
      {rest.length > 0 && <h2 style={{ marginTop: 32 }}>Earlier</h2>}
      <div style={{ display: "grid", gap: 16 }}>{rest.map((v) => <ApprovalCard key={v.id} v={view(v)} accounts={options} timezone={tz} />)}</div>
    </main>
  );
}
