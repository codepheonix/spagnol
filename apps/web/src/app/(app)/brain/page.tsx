import Link from "next/link";
import { prisma } from "@sm/db";
import { brainSettings, getAiConfig, getSecretSetting, zoneOffsetMinutes } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { BrainSettingsForm, IdeaCard, type IdeaView } from "@/components/BrainBoard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Content brain" };

export default async function BrainPage() {
  const user = await requireUser();
  const brand = await requireBrand(user);
  const s = brainSettings(brand);
  const [ai, yt, runs, ideas, media] = await Promise.all([
    getAiConfig(),
    getSecretSetting("youtube.apiKey").then((v) => Boolean(v ?? process.env.YOUTUBE_API_KEY)),
    prisma.researchRun.findMany({ where: { brandId: brand.id }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.contentIdea.findMany({ where: { brandId: brand.id }, orderBy: { createdAt: "desc" }, take: 60 }),
    prisma.mediaAsset.findMany({ where: { brandId: brand.id, status: "ready" }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, originalName: true } }),
  ]);
  const tz = brand.timezone;
  const toLocal = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() + zoneOffsetMinutes(d, tz) * 60_000).toISOString().slice(0, 16); };
  const view = (i: (typeof ideas)[number]): IdeaView => ({ id: i.id, status: i.status, title: i.title, hook: i.hook, script: i.script, scenes: i.scenes as IdeaView["scenes"], caption: i.caption, hashtags: i.hashtags, platforms: i.platforms as IdeaView["platforms"], slots: ((i.slots ?? []) as Array<{ platform: IdeaView["platforms"][number]; at: string }>).map((x) => ({ ...x, local: toLocal(x.at) })), reasoning: i.reasoning, sourceUrls: i.sourceUrls, mediaId: i.mediaId, note: i.note });
  const waiting = ideas.filter((i) => i.status === "proposed");
  const decided = ideas.filter((i) => i.status !== "proposed").slice(0, 20);
  const last = runs[0];
  const f = (last?.findings ?? {}) as { hooks?: string[]; structure?: string[]; length?: string; captions?: string[]; hashtags?: string[]; postingTimes?: string[]; avoid?: string[]; notes?: string[] };
  const sources = (last?.sources ?? []) as Array<{ title: string; url: string; kind: string; metric?: string | null }>;
  const when = (d: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(d);
  const list = (title: string, xs?: string[]) => (xs && xs.length ? <div><b>{title}</b><ul className="small" style={{ margin: "4px 0 10px", paddingLeft: 18 }}>{xs.map((x) => <li key={x}>{x}</li>)}</ul></div> : null);

  return (
    <div>
      <h1>Content brain</h1>
      <p className="lead muted">It studies what is getting views in your niche, plans original videos and posts in that style, and waits for your approval. Approved LinkedIn and Instagram posts go out by themselves at the chosen time; TikTok ones go to the <Link href="/tiktok">TikTok folders</Link>.</p>
      <BrainSettingsForm brandId={brand.id} ready={{ ai: Boolean(ai?.model), youtube: yt }} initial={{ enabled: s.enabled, niche: s.niche, keywords: s.keywords, platforms: s.platforms, ideasPerRun: s.ideasPerRun, language: s.language, maxSearches: s.maxSearches }} />

      <h2>Waiting for your approval ({waiting.length})</h2>
      {waiting.length === 0 ? <p className="muted">Nothing is waiting. Press Research now, or switch on the weekly research.</p> : waiting.map((i) => <IdeaCard key={i.id} idea={view(i)} media={media.map((m) => ({ id: m.id, name: m.originalName }))} timezone={tz} />)}

      <h2>Latest research</h2>
      {!last ? <p className="muted">No research yet.</p> : (
        <div className="card">
          <p className="small muted" style={{ marginTop: 0 }}>
            {when(last.createdAt)} · <span className={`badge ${last.status === "done" ? "ok" : last.status === "failed" ? "err" : "warn"}`}>{last.status}</span> · {last.model ?? "—"} · {last.webSearches} web searches · {last.inputTokens + last.outputTokens} tokens · {sources.length} sources
          </p>
          {last.error && <div className="msg err">{last.error}</div>}
          {f.notes && f.notes.length > 0 && <div className="msg info">{f.notes.join(" ")}</div>}
          {list("Hooks that work", f.hooks)}{list("Structure", f.structure)}{f.length ? <p><b>Length:</b> {f.length}</p> : null}{list("Captions", f.captions)}{list("Posting times", f.postingTimes)}{list("Avoid", f.avoid)}
          {sources.length > 0 && (
            <details><summary className="small">Sources ({sources.length})</summary>
              <ul className="small" style={{ paddingLeft: 18 }}>{sources.map((x) => <li key={x.url}><span className="badge">{x.kind}</span> <a href={x.url} target="_blank" rel="noreferrer noopener">{x.title}</a>{x.metric ? <span className="muted"> · {x.metric}</span> : null}</li>)}</ul>
            </details>
          )}
        </div>
      )}

      {decided.length > 0 && (<><h2>Decided</h2>{decided.map((i) => <IdeaCard key={i.id} idea={view(i)} media={[]} timezone={tz} />)}</>)}
    </div>
  );
}
