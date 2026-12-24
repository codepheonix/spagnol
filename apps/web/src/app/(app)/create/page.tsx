import Link from "next/link";
import { prisma } from "@sm/db";
import { OUTPUTS, VIDEO_STYLES, getAiConfig, listWorkers, referenceBasis } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { GenerateForm, ReferenceCard } from "@/components/Flow";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI Content Studio" };

const ASPECTS = ["Subject", "Opening hook", "Educational approach", "Storytelling structure", "Presentation style", "Scene progression", "Editing rhythm", "Visual techniques", "Demonstrations", "Conclusion"] as const;
export default async function CreatePage({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const user = await requireUser(), brand = await requireBrand(user), sp = await searchParams;
  const [ai, workers, ref, running] = await Promise.all([getAiConfig(), listWorkers(user.id), sp.reference ? prisma.videoReference.findFirst({ where: { id: sp.reference, brandId: brand.id } }) : null, prisma.campaign.findFirst({ where: { brandId: brand.id, status: { in: ["planning", "writing", "producing"] } }, select: { id: true } })]);
  const basis = ref ? referenceBasis(ref) : null, s = (ref?.analysis as { structure?: { seconds: number; shots: number } } | null)?.structure, m = ref?.metrics as { views?: number; likes?: number; comments?: number; publishedAt?: string } | null;
  const known: Record<string, string> = ref ? { Subject: ref.title || "Not given by the platform", ...(basis!.basis === "footage" && s ? { "Editing rhythm": `${s.shots} shots in ${s.seconds} s: one cut about every ${(s.seconds / Math.max(1, s.shots)).toFixed(1)} s (measured)`, "Scene progression": `${s.shots} shots (measured)` } : {}) } : {};
  const online = workers.some((w) => w.online);
  return (
    <main className="page">
      <h1>AI Content Studio</h1>
      <ol className="row small muted" style={{ gap: 18, listStyle: "none", padding: 0, flexWrap: "wrap" }}><li>1. <Link href="/discover">Discover</Link></li><li><b>2. Generate</b></li><li>3. <Link href="/edit">Edit</Link></li><li>4. <Link href="/publish">Publish</Link></li></ol>
      {!ref && <div className="msg" role="status">No reference is attached. <Link href="/discover">Choose one in Discover Trends</Link>, or describe what you want below and generate without a reference.</div>}
      {ref && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16, alignItems: "start", marginTop: 12 }}>
        <div><h2 style={{ marginTop: 0 }}>Your reference</h2><ReferenceCard brandId={brand.id} actions={false} saved r={{ id: ref.id, platform: ref.platform, url: ref.url, externalId: ref.externalId, title: ref.title, author: ref.author, publishedAt: m?.publishedAt ?? null, ...(m ? { views: m.views ?? null, likes: m.likes ?? null, comments: m.comments ?? null, source: ref.metricsSource } : {}) }} />
          {ref.url && <p className="small"><a href={ref.url} target="_blank" rel="noreferrer noopener">Watch the original</a></p>}</div>
        <div className="card"><h2 style={{ marginTop: 0 }}>What is known about it</h2>
          <p className="small"><span className={`badge ${basis!.basis === "footage" ? "ok" : "warn"}`}>{basis!.basis === "footage" ? "Footage analysed" : "Metadata only"}</span> {basis!.label}</p>
          <div className="table-wrap"><table><tbody>{ASPECTS.map((a) => <tr key={a}><th scope="row" style={{ textAlign: "left", whiteSpace: "nowrap" }}>{a}</th><td className="small">{known[a] ?? <span className="muted">Not known: it can only be seen in the footage, which was not watched.</span>}</td></tr>)}</tbody></table></div>
          <p className="small muted" style={{ marginBottom: 0 }}>Your version takes the subject and what makes it useful. It copies none of the reference&apos;s words, pictures, voice or branding.</p></div>
      </div>}
      <section className="card" style={{ marginTop: 16 }}>
        <GenerateForm brandId={brand.id} referenceId={ref?.id ?? null} running={running?.id ?? null}
          outputs={Object.entries(OUTPUTS).map(([id, o]) => ({ id, label: o.label, built: o.built, why: "why" in o ? o.why : null }))}
          styles={Object.entries(VIDEO_STYLES).map(([id, v]) => [id, v.label] as [string, string])}
          canWrite={Boolean(ai?.model)} writeWhy="No AI model is set up yet, so nothing can be written."
          canRender={online} renderWhy={workers.length ? "No video worker is online right now." : "No video worker is connected yet."} />
      </section>
      <p className="small muted" style={{ marginTop: 12 }}>Model in use: {ai?.model ? `${ai.provider}: ${ai.model}` : "none"}. A paid model shows its estimated cost on the next screen before each step and stops at your limits (<Link href="/ai">AI settings</Link>).</p>
    </main>
  );
}
