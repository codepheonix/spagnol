import Link from "next/link";
import { prisma } from "@sm/db";
import { tiktokFolders, tiktokPostText } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { CopyButton } from "@/components/CopyButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "TikTok folders" };

/** Approved TikTok posts, by day and time, for posting by hand. TikTok is not posted automatically. */
export default async function TikTokPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const user = await requireUser();
  const brand = await requireBrand(user);
  const { week } = await searchParams;
  const base = week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? new Date(`${week}T12:00:00Z`) : new Date();
  const folders = await tiktokFolders(user.id, brand.id, base);
  const ids = folders.flatMap((f) => f.times.flatMap((t) => t.items.map((i) => i.ideaId)));
  const ideas = new Map((await prisma.contentIdea.findMany({ where: { id: { in: ids } } })).map((i) => [i.id, i]));
  const shift = (days: number) => new Date(new Date(`${folders[0]!.date}T12:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
  const total = ids.length;
  return (
    <div>
      <h1>TikTok folders</h1>
      <p className="lead muted">TikTok is posted by you: open the day, then the time, copy the text and download the video. Times are in {brand.timezone}.</p>
      <div className="row" style={{ marginBottom: 14 }}>
        <Link className="btn small" href={`/tiktok?week=${shift(-7)}`}>Previous week</Link>
        <b>{folders[0]!.date} to {folders[6]!.date}</b>
        <Link className="btn small" href={`/tiktok?week=${shift(7)}`}>Next week</Link>
        <span className="muted small">{total} {total === 1 ? "video" : "videos"} this week</span>
      </div>
      {folders.map((f) => (
        <details key={f.day} className="card folder" open={f.times.length > 0}>
          <summary><b>{f.day}</b> <span className="muted small">{f.date} · {f.times.reduce((n, t) => n + t.items.length, 0)} posts</span></summary>
          {f.times.length === 0 ? <p className="muted small">Nothing for this day.</p> : f.times.map((t) => (
            <details key={t.time} className="folder-time" open>
              <summary><b>{t.time}</b></summary>
              {t.items.map((i) => {
                const idea = ideas.get(i.ideaId)!;
                return (
                  <div key={i.ideaId} className="tt-item">
                    <div><b>{i.title}</b></div>
                    <pre className="tt-text">{tiktokPostText(idea)}</pre>
                    <div className="row">
                      <CopyButton text={tiktokPostText(idea)} label="Copy caption and hashtags" />
                      <a className="btn small" href={`/api/brain/ideas/${i.ideaId}/tiktok`}>Download text</a>
                      {i.mediaId ? <a className="btn small" href={`/api/media/${i.mediaId}`} download>Download video</a> : <><span className="badge warn">Video not made yet</span> <a className="btn small" href={`/brain#idea-${i.ideaId}`}>Make video</a></>}
                    </div>
                  </div>
                );
              })}
            </details>
          ))}
        </details>
      ))}
    </div>
  );
}
