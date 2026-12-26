import { EditPiece, StopGeneration } from "@/components/Flow";
import { prisma } from "@sm/db";
import { AGENTS, EDU_PARTS, FORMATS, LEGAL_KINDS, OBJECTIVES, REJECT_REASONS, capabilityMatrix, evaluateItems, getCampaign, postText, type AgentPlatform, type EduPart, type EduReview, type FormatId, type Lesson, type ObjectiveId } from "@sm/core";
import { assistantState, pasteText } from "@sm/core";
import { requireUser } from "@/lib/auth";
import { AssistantWriter } from "@/components/AssistantWriter";
import { ItemDecision, Recheck, RewriteHeld, Refresher, type CheckView } from "@/components/Autopilot";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campaign" };
const PART: Record<EduPart, string> = { usefulness: "Educational usefulness", demonstration: "Practical demonstration", accuracy: "Factual accuracy", clarity: "Visual clarity", story: "Storytelling and opening", language: "Audio and language quality" };
const BY = { rule: "fixed rule", evidence: "checked against the recording and the sources", reviewer: "second model", render: "measured on the finished video" } as const;
const LEGAL_LABEL: Record<string, string> = LEGAL_KINDS;
const STATE: Record<string, string> = { planned: "Planned", writing: "Being written", producing: "Files being made", held: "Held back by quality control", ready: "Ready for you", approved: "Approved", rejected: "Rejected", scheduled: "Scheduled" };
const CSTATE: Record<string, string> = { planning: "Planning the week", writing: "Writing the pieces", producing: "Producing the files", review: "Ready for your review", failed: "Stopped with an error", stopped: "Stopped by you" };
interface Repeat { a: string; b: string; aspect: string; level: string; score: number }

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(), c = await getCampaign(user.id, (await params).id);
  const evaluation = await evaluateItems(c.id);
  const [routes, accounts, media] = await Promise.all([capabilityMatrix(c.brandId), prisma.socialAccount.findMany({ where: { brandId: c.brandId, status: "connected" } }), prisma.mediaAsset.findMany({ where: { id: { in: c.items.flatMap((i) => i.mediaIds) } }, select: { id: true, mimeType: true } })]);
  const mime = new Map(media.map((m) => [m.id, m.mimeType])), d = c.diversity as { ok: boolean; method: string; pieces: number; comparedWithEarlier: number; pillars: number; formats: number; platforms: number; highest: Record<string, number>; repeats: Repeat[] } | null;
  const active = ["planning", "writing", "producing"].includes(c.status), notes = ((c.plan as { notes?: string[] } | null)?.notes ?? []);
  const answers = c.answers as Record<string, { model: string; ms?: number }>, calls = Object.entries(answers).filter(([k]) => k !== "research");
  const byAssistant = Boolean((c.config as { writer?: object } | null)?.writer), writing = byAssistant && active ? await assistantState(user.id, c.brandId, c.id) : null;
  return (
    <main className="page">
      <Refresher active={active && !writing?.task} />
      <p className="small"><a href="/autopilot">Autopilot</a></p>
      <h1>Week of {c.weekOf.toISOString().slice(0, 10)} — {c.brand.name}</h1>
      <p style={{ maxWidth: 760 }}>{c.instruction}</p>
      <p className="small muted"><span className={`badge ${c.status === "review" ? "ok" : ""}`}>{CSTATE[c.status] ?? c.status}</span> Planned and written by {byAssistant ? "an outside assistant" : c.aiProvider === "local" ? "a worker's own model" : c.aiProvider} ({c.aiModel}). {calls.length} model answers kept{calls.length ? `, ${Math.round(calls.reduce((t, [, a]) => t + (a.ms ?? 0), 0) / 60000)} minutes of writing` : ""}.{active ? " This page updates by itself." : ""}</p>
      {c.error && <div className="msg err" role="alert">{c.error}</div>}
      {notes.map((n) => <div key={n} className="msg" role="note">{n}</div>)}
      {!active && c.items.some((i) => i.content !== null) && <Recheck id={c.id} />}
      {writing && writing.state !== "making" && <AssistantWriter campaignId={c.id} step={writing.next} task={writing.task ? { id: writing.task.task_id, about: writing.task.about, text: pasteText(writing.task) } : null} />}
      {active && <StopGeneration id={c.id} />}
      {!active && <RewriteHeld id={c.id} held={c.items.filter((i) => i.status === "held" && !i.projectId && !i.mediaIds.length).length} />}
      <p className="small"><a href={`/api/campaigns/${c.id}/history`}>Download the complete record of this run</a> <span className="muted">(every question, answer, check, production step, cost and action by a person)</span></p>

      {d && <section className="card">
        <h2 style={{ marginTop: 0 }}>Diversity report</h2>
        <p className="small">{d.pieces} pieces on {d.platforms} platforms, in {d.formats} formats, across {d.pillars} content pillars. Compared with each other and with {d.comparedWithEarlier} earlier pieces. <span className={`badge ${d.ok ? "ok" : ""}`}>{d.ok ? "No repeated idea found" : "Repetition found"}</span></p>
        <p className="small muted">{d.method} Closest pair inside this week: openings {Math.round((d.highest.opening ?? 0) * 100)}%, subjects {Math.round((d.highest.subject ?? 0) * 100)}%, whole wording {Math.round((d.highest.wording ?? 0) * 100)}%, captions {Math.round((d.highest.caption ?? 0) * 100)}% alike (a repeat starts at 55 to 70%).</p>
        {d.repeats.length > 0 && <div className="table-wrap"><table><thead><tr><th>Piece</th><th>Too close to</th><th>In its</th><th>Alike</th></tr></thead><tbody>{d.repeats.map((r, i) => <tr key={i}><td>{r.a}</td><td>{r.b}</td><td>{r.aspect}{r.level === "advice" ? " (advice)" : ""}</td><td>{Math.round(r.score * 100)}%</td></tr>)}</tbody></table></div>}
      </section>}

      {c.items.length === 0 && active && !writing?.task && <p className="muted">The AI Brain is planning the week…</p>}
      {c.items.map((i) => {
        const brief = i.brief as { subject: string; why: string; audience: string; angle: string; note?: string | null; source?: { title: string; url: string; from: string } | null; editionOf?: number; edu?: Lesson; sources?: Array<{ title: string; url: string; kind: string }>; production?: { label: string; tier: string; why: string; time: string; cost: string; alternatives: Array<{ label: string; state: string; why: string }> } }, format = i.format as FormatId, route = routes.find((r) => r.platform === i.platform && r.format === i.format);
        const edu = (i.qc as { education?: EduReview } | null)?.education, law = (i.qc as { legal?: { needed: boolean; verified: boolean; claims: Array<{ lawTitle: string; article: string; url: string; lastVerified: string; kind: string }>; unsupported: string[] } } | null)?.legal;
        const checks = ((i.qc as { checks?: CheckView[] } | null)?.checks ?? []), text = i.content ? postText(format, i.content) : "", posts = format === "thread" && i.content ? (i.content as { posts: string[] }).posts : null;
        const images = i.mediaIds.filter((m) => mime.get(m)?.startsWith("image/")), pdf = i.mediaIds.find((m) => mime.get(m) === "application/pdf"), video = i.mediaIds.find((m) => mime.get(m)?.startsWith("video/"));
        return (
          <article className="card" key={i.id} style={{ marginTop: 16 }}>
            <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <h2 style={{ margin: 0 }}>{i.index + 1}. {AGENTS[i.platform as AgentPlatform].label.replace(" agent", "")}: {FORMATS[format].label}</h2>
              <span className={`badge ${["ready", "approved", "scheduled"].includes(i.status) ? "ok" : ""}`}>{STATE[i.status] ?? i.status}</span>
            </div>
            <p className="small muted" style={{ margin: "4px 0" }}>Pillar: {i.pillar ?? "—"} · Purpose: {OBJECTIVES[(i.objective ?? "authority") as ObjectiveId].label} · {i.language === "it" ? "Italian" : "English"}{i.aiModel ? ` · written by ${i.aiModel}${i.attempts > 1 ? ", corrected once" : ""}` : ""}</p>
            <p className="small" style={{ margin: "6px 0" }}><b>Subject:</b> {brief.subject}<br /><b>Why now:</b> {brief.why}<br /><b>For:</b> {brief.audience}<br /><b>Idea:</b> {brief.angle}{brief.source ? <><br /><b>Builds on:</b> <a href={brief.source.url} target="_blank" rel="noreferrer">{brief.source.title}</a> ({brief.source.from}; title and description only)</> : null}</p>
            {brief.editionOf !== undefined && <p className="small muted" style={{ margin: "4px 0" }}>{i.language === "it" ? "Italian" : "English"} edition of piece {brief.editionOf + 1}: written separately from the same brief, with the same facts.</p>}
            {brief.production && <details className="small" style={{ margin: "4px 0" }}><summary><b>Made with:</b> {brief.production.label} ({brief.production.tier}). {brief.production.why}</summary><p style={{ margin: "6px 0" }}>Time: {brief.production.time} Cost: {brief.production.cost}</p><ul style={{ paddingLeft: 18, margin: 0 }}>{brief.production.alternatives.map((x) => <li key={x.label}>{x.label}: {x.state === "ready" ? "could also run now" : x.why}</li>)}</ul></details>}
            {brief.note && <div className="msg" role="note">{brief.note}</div>}
            {i.error && <div className="msg err" role="alert">{i.error}</div>}
            {i.rejectReason && <p className="small">Rejected: {i.rejectReason}</p>}
            {video && <video src={`/api/media/${video}`} controls playsInline preload="metadata" style={{ width: 260, aspectRatio: "9 / 16", borderRadius: 12, background: "#000" }} />}
            {images.length > 0 && !video && <div className="row" style={{ gap: 8, overflowX: "auto", paddingBottom: 6 }}>{images.map((m, k) => <a key={m} href={`/api/media/${m}`} target="_blank" rel="noreferrer">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/api/media/${m}`} alt={`Page ${k + 1}`} loading="lazy" style={{ height: 300, borderRadius: 8, display: "block" }} /></a>)}</div>}
            {(pdf || images.length > 0 || video) && <p className="small">Files: {pdf ? <a href={`/api/media/${pdf}`} target="_blank" rel="noreferrer">PDF document</a> : null}{pdf && images.length ? " · " : ""}{images.length > 0 && !video ? `${images.length} image${images.length === 1 ? "" : "s"} (open one to save it)` : ""}{video ? <a href={`/api/media/${video}`} target="_blank" rel="noreferrer">MP4 video</a> : null}</p>}
            {posts ? <ol className="small" style={{ paddingLeft: 20 }}>{posts.map((p, k) => <li key={k} style={{ marginBottom: 6 }}>{p} <span className="muted">({p.length} characters)</span></li>)}</ol> : text ? <details open={!video && images.length === 0}><summary>{FORMATS[format].kind === "text" ? "Text" : "Text posted with it"}</summary><p className="small" style={{ whiteSpace: "pre-wrap" }}>{text}</p></details> : null}
            {brief.edu && <details className="small" style={{ margin: "4px 0" }}><summary><b>Lesson plan:</b> {brief.edu.objective}</summary>
              <p style={{ margin: "6px 0" }}><b>For:</b> {brief.edu.audience}, {brief.edu.level}{brief.edu.series ? <> · <b>Series:</b> {brief.edu.series}</> : null}<br /><b>Problem:</b> {brief.edu.problem}<br /><b>Before starting:</b> {brief.edu.prerequisites.join("; ") || "nothing"}<br /><b>Expected result:</b> {brief.edu.expectedResult}<br /><b>How the viewer checks it:</b> {brief.edu.verification}<br /><b>Limits:</b> {brief.edu.limitations.join("; ")}<br /><b>Takeaway:</b> {brief.edu.takeaway}<br /><b>Next lesson:</b> {brief.edu.nextLesson}</p>
              <p style={{ margin: "6px 0 2px" }}><b>Actions shown, each one on the recording:</b></p><ol style={{ paddingLeft: 20, margin: 0 }}>{brief.edu.actions.map((x) => <li key={x.step} value={x.step}>{x.text}</li>)}</ol>
              {brief.edu.untested.length > 0 && <p style={{ margin: "6px 0" }}><b>Not tested here, and said so in the video:</b> {brief.edu.untested.join("; ")}</p>}
            </details>}
            {brief.sources && brief.sources.length > 0 && <p className="small" style={{ margin: "4px 0" }}><b>Sources:</b> {brief.sources.map((x, k) => <span key={x.url}>{k ? " · " : ""}<a href={x.url} target="_blank" rel="noreferrer">{x.title}</a></span>)}</p>}
            {law?.needed && <div className="msg" role="note"><b>Speaks about the law.</b> {law.verified ? "Every statement rests on a stored official source. A person must approve it; Autopilot never schedules it alone." : `Held: ${law.unsupported.length ? `no stored source for “${law.unsupported[0]}”` : "no approved official source is stored for this subject"}.`}{law.claims.length > 0 && <ul style={{ paddingLeft: 18, margin: "6px 0 0" }}>{law.claims.map((x) => <li key={x.url + x.article}><a href={x.url} target="_blank" rel="noreferrer">{x.lawTitle}, {x.article}</a> ({LEGAL_LABEL[x.kind] ?? x.kind}; checked {x.lastVerified})</li>)}</ul>}</div>}
            {edu && <details open={!edu.passed}><summary><b>Automated review of the script: {edu.pending.length && !edu.mandatory.length ? `${edu.score} so far` : `${edu.score} out of 100`}</b> (needs {edu.threshold}) <span className={`badge ${edu.passed ? "ok" : ""}`}>{edu.mandatory.length ? "Refused" : edu.passed ? "Passed the automated checks" : edu.pending.length ? "Not finished" : "Below the line"}</span></summary>
              <p className="small muted">A machine&apos;s reading of the script. It does not look at the picture and it is not your approval.</p>
              {edu.mandatory.length > 0 && <div className="msg err" role="alert">Refused whatever the score: {edu.mandatory.join("; ")}</div>}
              <div className="table-wrap"><table><thead><tr><th>Part</th><th>Points</th></tr></thead><tbody>{(Object.keys(EDU_PARTS) as EduPart[]).map((k) => <tr key={k}><td>{PART[k]}</td><td>{edu.parts[k].points} of {edu.parts[k].of}</td></tr>)}</tbody></table></div>
              <ul className="small" style={{ paddingLeft: 18 }}>{edu.lines.map((l) => <li key={l.name}><b>{l.points} of {l.of}</b> — {l.name}: {l.detail} <span className="muted">({BY[l.by]})</span></li>)}</ul>
              <p className="small muted">{edu.reviewer ? `Second reader: ${edu.reviewer}, a different model from the writer.` : "No second model read this piece; its points for a reader's judgement are not counted."} {edu.pending.join(" ")} {edu.note}</p>
            </details>}
            {checks.length > 0 && <details><summary>Quality control: {checks.filter((k) => k.ok === false && k.level === "critical").length ? "held back" : "passed"} ({checks.filter((k) => k.ok === true).length} passed, {checks.filter((k) => k.ok === false).length} failed, {checks.filter((k) => k.ok === null).length} for you to judge)</summary>
              <ul className="small" style={{ paddingLeft: 18 }}>{checks.map((k) => <li key={k.name}><b>{k.ok === true ? "Passed" : k.ok === false ? (k.level === "critical" ? "Failed" : "Advice") : "Yours to judge"}</b> — {k.name}: {k.detail}</li>)}</ul></details>}
            {evaluation[i.id] && <details><summary><b>{evaluation[i.id]!.line}</b></summary>
              <div className="table-wrap"><table><thead><tr><th>Judged on</th><th>Result</th><th>By</th><th>Why</th></tr></thead><tbody>{evaluation[i.id]!.judged.map((j) => <tr key={j.dimension}><td>{j.dimension}</td><td><span className={`badge ${j.verdict === "passed" ? "ok" : j.verdict === "failed" ? "err" : ""}`}>{j.verdict === "passed" ? "Passed" : j.verdict === "failed" ? "Failed" : "Not judged"}</span></td><td className="small">{j.by}</td><td className="small">{j.why}</td></tr>)}</tbody></table></div>
            </details>}
            {i.content !== null && <details open={c.status === "review" && i.status === "ready"}><summary><b>Change this piece</b></summary><EditPiece id={i.id} status={i.status} content={i.content} video={video ?? null} canChange={["held", "rejected", "ready", "approved"].includes(i.status) && ["review", "producing", "writing", "failed"].includes(c.status)} /></details>}
            <ItemDecision id={i.id} status={i.status} zone={c.brand.timezone} reasons={Object.entries(REJECT_REASONS)} canPublish={route?.route === "publish"} why={route?.why ?? "This format is prepared as files to post by hand."} accounts={accounts.filter((x) => x.provider === AGENTS[i.platform as AgentPlatform].provider).map((x) => [x.id, x.displayName ?? x.provider])} />
          </article>
        );
      })}
    </main>
  );
}
