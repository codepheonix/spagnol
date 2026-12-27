import Link from "next/link";
import { prisma } from "@sm/db";
import { OUTPUTS, VIDEO_STYLES, geminiSettings, getAiConfig, listWorkers, referenceBasis, watchedOf } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { GenerateForm, ReferenceCard } from "@/components/Flow";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI Content Studio" };

const ASPECTS = ["Subject", "Opening hook", "What is explained", "Demonstrations", "Software shown", "Editing rhythm", "Claims the creator makes (not checked)", "Ending", "Call to action"] as const;
export default async function CreatePage({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const user = await requireUser(), brand = await requireBrand(user), sp = await searchParams;
  const [gemini, page, ai, workers, ref, running] = await Promise.all([geminiSettings(), prisma.socialAccount.count({ where: { brandId: brand.id, provider: "linkedin", accountType: "organization", status: "connected" } }), getAiConfig(), listWorkers(user.id), sp.reference ? prisma.videoReference.findFirst({ where: { id: sp.reference, brandId: brand.id } }) : null, prisma.campaign.findFirst({ where: { brandId: brand.id, status: { in: ["planning", "writing", "producing"] } }, select: { id: true } })]);
  const basis = ref ? referenceBasis(ref) : null, s = (ref?.analysis as { structure?: { seconds: number; shots: number } } | null)?.structure, m = ref?.metrics as { views?: number; likes?: number; comments?: number; publishedAt?: string } | null;
  const w = ref ? watchedOf(ref) : null, o = w?.observed, j = (x: string[] | undefined) => (x?.length ? x.join("; ") : "None seen");
  const known: Record<string, string> = !ref ? {} : o ? { Subject: o.subject, "Opening hook": `${o.hook}${o.hookSeconds ? ` (about ${o.hookSeconds} s)` : ""}`, "What is explained": o.explanation, Demonstrations: j(o.demonstrations), "Software shown": j(o.software), "Editing rhythm": o.rhythm, "Claims the creator makes (not checked)": j(o.claims), Ending: o.ending, "Call to action": o.callToAction || "None" } : { Subject: ref.title || "Not given by the platform", ...(basis!.basis === "footage" && s ? { "Editing rhythm": `${s.shots} shots in ${s.seconds} s (measured)` } : {}) };
  const online = workers.some((w) => w.online);
  return (
    <main className="page">
      <h1>AI Content Studio</h1>
      <ol className="row small muted" style={{ gap: 18, listStyle: "none", padding: 0, flexWrap: "wrap" }}><li>1. <Link href="/discover">Discover</Link></li><li><b>2. Generate</b></li><li>3. <Link href="/edit">Edit</Link></li><li>4. <Link href="/publish">Publish</Link></li></ol>
      {!ref && <div className="msg" role="status">No reference is attached. <Link href="/discover">Choose one in Discover Trends</Link>, or describe what you want below and generate without a reference.</div>}
      {ref && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16, alignItems: "start", marginTop: 12 }}>
        <div><h2 style={{ marginTop: 0 }}>Your reference</h2><ReferenceCard brandId={brand.id} saved r={{ id: ref.id, watch: ref.status === "queued" || ref.status === "analysing" ? ref.status : ref.status === "failed" ? "failed" : w ? "watched" : "none", watchError: ref.error, platform: ref.platform, url: ref.url, externalId: ref.externalId, title: ref.title, author: ref.author, publishedAt: m?.publishedAt ?? null, ...(m ? { views: m.views ?? null, likes: m.likes ?? null, comments: m.comments ?? null, source: ref.metricsSource } : {}) }} /></div>
        <div className="card"><h2 style={{ marginTop: 0 }}>What is known about it</h2>
          <p className="small"><span className={`badge ${basis!.basis === "metadata" ? "warn" : "ok"}`}>{basis!.basis === "footage" ? "Footage analysed" : basis!.basis === "watched" ? "Watched" : "Metadata only"}</span> {basis!.label}</p>
          <div className="table-wrap"><table><tbody>{ASPECTS.map((a) => <tr key={a}><th scope="row" style={{ textAlign: "left", whiteSpace: "nowrap" }}>{a}</th><td className="small">{known[a] ?? <span className="muted">Not known: the video was not watched.</span>}</td></tr>)}</tbody></table></div>
          {w && <><details style={{ marginTop: 10 }}><summary>Scenes with their times ({w.observed.scenes.length})</summary><div className="table-wrap"><table><tbody>{w.observed.scenes.map((x, i) => <tr key={i}><th scope="row" style={{ whiteSpace: "nowrap", textAlign: "left" }}>{x.from}–{x.to}</th><td className="small">{x.what}<div className="muted">{x.visual}</div></td></tr>)}</tbody></table></div></details>
            <h3>Gemini&apos;s judgement, not a fact</h3><ul className="small" style={{ paddingLeft: 18 }}><li>Level: {w.inferred.difficulty}. For: {w.inferred.audience}</li>{w.inferred.whyItWorks.map((x) => <li key={x}>Works well: {x}</li>)}{w.inferred.weaknesses.map((x) => <li key={x}>Left unclear: {x}</li>)}{w.inferred.improvements.map((x) => <li key={x}>Ours can: {x}</li>)}</ul></>}
          <p className="small muted" style={{ marginBottom: 0 }}>Your version takes the subject and what makes it useful. It copies none of the reference&apos;s words, pictures, voice or branding.</p></div>
      </div>}
      <section className="card" style={{ marginTop: 16 }}>
        <GenerateForm brandId={brand.id} referenceId={ref?.id ?? null} running={running?.id ?? null}
          outputs={Object.entries(OUTPUTS).map(([id, o]) => ({ id, label: o.label, built: o.built, why: "why" in o ? o.why : null }))}
          styles={Object.entries(VIDEO_STYLES).map(([id, v]) => [id, v.label] as [string, string])}
          companyPage={page > 0} canWrite={Boolean(gemini || ai?.model)} writeWhy="No AI model is set up yet."
          canRender={online} renderWhy={workers.length ? "No video worker is online right now." : "No video worker is connected yet."} />
      </section>
      <p className="small muted" style={{ marginTop: 12 }}>Model in use: {gemini ? `Gemini: ${gemini.model} (free)` : ai?.model ? `${ai.provider}: ${ai.model}` : "none"}. A paid model shows its estimated cost on the next screen before each step and stops at your limits (<Link href="/ai">AI settings</Link>).</p>
    </main>
  );
}
