import Link from "next/link";
import { FORMS, PUBLISH_MODES, ALWAYS_HUMAN, automationStatus, autopilotOf, clockNow, comparisonBoard, continuousOf, discoveryHistory, editorialBoard, getSetting, knowledgeBoard, lastRehearsal, performanceRows, policyBoard, providerBoard } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { AddExperiments, ContinuousSettings, MissionForm, PolicyForm, ProduceBrief, ProviderKey, Rehearse, RunDay, RunProvider, TestClock } from "@/components/Continuous";

export const dynamic = "force-dynamic";
export const metadata = { title: "Continuous channel" };

const STATE: Record<string, [string, string]> = { available: ["Available", "ok"], connected: ["Connected", "ok"], credentials_required: ["Credentials required", "warn"], approval_required: ["Approval required", "warn"], rate_limited: ["Rate limited", "warn"], unavailable: ["Unavailable", "err"], not_run: ["Not run yet", ""] };
const FACT: Record<string, string> = { registry: "Registry record", maker_claim: "The maker's claim", independent: "Independent measurement", community: "Community report", own_test: "Our own test", editorial: "Editorial opinion" };
const BRIEF: Record<string, [string, string]> = { proposed: ["Proposed", ""], researched: ["Researched", "info"], prepared: ["In production", "warn"], approved: ["Approved", "ok"], scheduled: ["Scheduled", "ok"], published: ["Published", "ok"], held: ["Held back", "err"], dropped: ["Dropped", ""] };
const ACTION: Record<string, [string, string]> = { schedule: ["Would be scheduled", "ok"], wait_for_approval: ["Waits for your approval", "warn"], draft: ["Kept as a draft", ""], hold: ["Held", "err"], nothing_yet: ["Nothing to publish yet", ""] };

export default async function ContinuousPage() {
  const user = await requireUser(), brand = await requireBrand(user), c = continuousOf(brand), a = autopilotOf(brand), clock = await clockNow();
  const zone = c.calendar.zone, when = (d: Date | string | null) => (d ? new Intl.DateTimeFormat("en-GB", { timeZone: zone, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(d)) : "—");
  const [providers, history, board, subjects, policies, env, rehearsal, reviews, comparisons, auto] = await Promise.all([providerBoard(brand.id), discoveryHistory(brand.id, 40), editorialBoard(brand.id, clock.now), knowledgeBoard(brand.id), policyBoard(user.id, brand.id), getSetting<string>("env.name"),
    lastRehearsal(brand.id), performanceRows(brand.id), comparisonBoard(brand.id), automationStatus(brand.id)]);
  const testInstall = Boolean(env) && env !== "production", days = board.runs.filter((r) => r.kind === "daily"), weeks = board.runs.filter((r) => r.kind === "weekly"), withFacts = subjects.filter((s) => s.facts.length);
  const byDay = new Map<string, typeof board.entries>(); for (const e of board.entries) { const k = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(e.at); byDay.set(k, [...(byDay.get(k) ?? []), e]); }
  const reh = rehearsal?.report as { rows?: Array<Record<string, string | null>> } | undefined, b = board.buffers;
  return (
    <main className="page">
      <h1>Continuous channel — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 760 }}>You say once what the channel is for. From then on it looks for subjects on a schedule, checks their sources, keeps thirty days of calendar filled, makes the pieces and learns from the figures. Nothing is published unless an account&apos;s own rule and your approvals allow it.</p>
      {clock.simulated && <div className="msg info" role="status">Test clock: this installation believes it is {when(clock.now)} ({zone}). Records written under the test clock are marked “simulated time”.</div>}

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>The mission <span className={`badge ${c.on ? "ok" : ""}`}>{c.on ? "Running" : "Off"}</span>{a.paused && <span className="badge err">Everything is stopped</span>}</h2>
        <MissionForm brandId={brand.id} mission={c.mission} on={c.on} />
      </section>

      <section className="card" id="automation" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>What runs without you</h2>
        <div className="table-wrap"><table><tbody>
          <tr><th scope="row">Scheduler</th><td><span className={`badge ${auto.scheduler.running ? "ok" : "err"}`}>{auto.scheduler.running ? "Running" : "Not answering"}</span> on {auto.scheduler.where}{auto.scheduler.secondsSinceLastBeat !== null && `, last sign ${auto.scheduler.secondsSinceLastBeat} seconds ago`}</td></tr>
          <tr><th scope="row">Next search for trends</th><td>{auto.discovery.next ? <>{when(auto.discovery.next)}, or within the hour after it. {auto.discovery.cycles.map((x) => `${x.cycle}: ${x.sources.map((s) => providers.find((p) => p.id === s)?.label ?? s).join(", ")}`).join(" · ")}</> : "None planned: the channel is off."}</td></tr>
          <tr><th scope="row">Last search</th><td>{auto.discovery.last ? `${providers.find((p) => p.id === auto.discovery.last!.source)?.label ?? auto.discovery.last.source}, ${when(auto.discovery.last.at)}: ${auto.discovery.last.found} found` : "None yet"}</td></tr>
          <tr><th scope="row">Writes on its own</th><td>{auto.generation.onItsOwn.writer ? <>{auto.generation.onItsOwn.writer.model} ({auto.generation.onItsOwn.writer.provider}){auto.generation.onItsOwn.writer.costsNothing ? ", without cost" : ""}. </> : "No model that your rules allow. "}{auto.generation.onItsOwn.on ? `Starts up to ${auto.generation.onItsOwn.piecesStartedPerDay} pieces a day.` : "Starting pieces on its own is switched off."}</td></tr>
          <tr><th scope="row">Needs an open chat</th><td>Writing by Claude or ChatGPT. The videos are made by the server either way.</td></tr>
          <tr><th scope="row">Watches videos</th><td>{auto.generation.watchingVideos.model ? `${auto.generation.watchingVideos.model}; ${auto.generation.watchingVideos.watchedLastDay} in the last 24 hours` : "Needs your Gemini key (Settings)"}</td></tr>
          <tr><th scope="row">Spending</th><td>Limit ${auto.spending.limitMonthUsd.toFixed(2)} a month; ${auto.spending.spentMonthUsd.toFixed(2)} spent. Paid models as a fallback: {auto.spending.paidFallback ? "allowed" : "off"}.</td></tr>
          <tr><th scope="row">Publishing</th><td>{auto.publishing.onHold ? "On hold: nothing goes out." : "Allowed, after your approval."}</td></tr>
        </tbody></table></div>
      </section>

      <section className="grid" style={{ marginTop: 16 }} aria-label="How far ahead the channel is ready">
        {[["Calendar reaches", `${b.calendarReachesDays} days`, `${b.calendarFilled} of ${b.calendarPlaces} places hold a subject`], ["Subjects", `${b.daysCovered.subjects} days`, `target ${c.calendar.buffers.proposed}`], ["Researched", `${b.daysCovered.researched} days`, `target ${c.calendar.buffers.researched}`], ["Prepared", `${b.daysCovered.prepared} days`, `target ${c.calendar.buffers.prepared}`], ["Approved", `${b.daysCovered.approved} days`, `target ${c.calendar.buffers.approved}`]].map(([l, v, n]) => (
          <div className="card" key={l}><div className="small muted">{l}</div><div style={{ fontSize: 26, fontFamily: "var(--font-display)" }}>{v}</div><div className="small muted">{n}</div></div>))}
      </section>

      <section className="card" id="providers">
        <h2 style={{ marginTop: 0 }}>Where it looks</h2>
        <p className="small muted" style={{ maxWidth: 760 }}>Each provider shows what its last real run said. One that needs credentials or an approval finds nothing until it has them, and nothing else is put in its place.</p>
        <div style={{ overflowX: "auto" }}><table>
          <thead><tr><th>Provider</th><th>State</th><th>Schedule</th><th>Last success</th><th>Results</th><th>Last error</th><th>What it can read</th><th></th></tr></thead>
          <tbody>{providers.map((p) => { const [label, cls] = STATE[p.state]!; return (
            <tr key={p.id}>
              <td><b>{p.label}</b><div className="small muted">{p.what}</div></td>
              <td><span className={`badge ${cls}`}>{label}</span>{p.needs && p.state !== "connected" && <div className="small muted" style={{ maxWidth: 260 }}>{p.needs}</div>}</td>
              <td className="small">{p.cycle ?? "—"}<div className="muted">{p.runs} run{p.runs === 1 ? "" : "s"}</div></td>
              <td className="small">{when(p.lastSuccess)}</td>
              <td className="small">{p.lastResults === null ? "—" : `${p.lastResults} found, ${p.lastAdded} new`}</td>
              <td className="small" style={{ maxWidth: 240 }}>{p.lastError ?? "—"}</td>
              <td className="small" style={{ maxWidth: 280 }}>{p.capabilities.join("; ")}<div className="muted">Cannot: {p.cannot.join("; ")}</div></td>
              <td>{p.state !== "approval_required" && p.state !== "credentials_required" && <RunProvider brandId={brand.id} id={p.id} />}</td>
            </tr>); })}</tbody>
        </table></div>
        <details style={{ marginTop: 12 }}><summary>Add credentials for YouTube or Reddit</summary>
          <p className="small muted" style={{ maxWidth: 760 }}>A key is checked with the provider before it is stored, kept encrypted and never shown again. Creating a YouTube Data API key is free within Google&apos;s daily quota; a Reddit application is free for personal use and needs Reddit&apos;s approval for commercial use.</p>
          <ProviderKey provider="youtube" /><ProviderKey provider="reddit" />
        </details>
      </section>

      <section className="card" id="history">
        <h2 style={{ marginTop: 0 }}>What ran on its own</h2>
        {history.length === 0 && days.length === 0 && <p className="small">Nothing has run yet. Start continuous operation above.</p>}
        {c.on && <div className="small muted" style={{ marginBottom: 10 }}>The director works once a day on its own. <RunDay brandId={brand.id} /></div>}
        {days.length > 0 && <><h3>The director&apos;s days</h3><div style={{ overflowX: "auto" }}><table>
          <thead><tr><th>Editorial day</th><th>State</th><th>Proposed</th><th>Researched</th><th>Placed</th><th>Production</th><th>Notes</th></tr></thead>
          <tbody>{days.map((r) => { const rep = r.report as Record<string, unknown>, prod = rep.production as { started?: string[]; note?: string } | undefined, model = Object.values((r.answers ?? {}) as Record<string, { model: string; ms: number }>)[0]; return (
            <tr key={r.id}><td>{r.dayKey}{r.simulated && <div className="small muted">simulated time</div>}</td><td><span className={`badge ${r.status === "done" ? "ok" : r.status === "failed" ? "err" : "warn"}`}>{r.status === "waiting" ? "Waiting for the model" : r.status}</span></td>
              <td>{String(rep.proposed ?? "—")}</td><td>{String(rep.researched ?? "—")}</td><td>{String(rep.placed ?? "—")}</td><td className="small">{prod?.started?.length ? prod.started.join("; ") : prod?.note ?? "—"}</td>
              <td className="small" style={{ maxWidth: 360 }}>{model ? `Subjects chosen by ${model.model} in ${Math.round(model.ms / 1000)} s. ` : ""}{String(rep.proposedNote ?? "")}{((rep.dropped as string[] | undefined) ?? []).length ? ` Dropped: ${(rep.dropped as string[]).join("; ")}` : ""}{r.error ?? ""}</td></tr>); })}</tbody>
        </table></div></>}
        {history.length > 0 && <><h3>Discovery runs</h3><div style={{ overflowX: "auto" }}><table>
          <thead><tr><th>When it ran</th><th>For the time</th><th>Provider</th><th>Cycle</th><th>Started by</th><th>Result</th><th>Found</th><th>New</th></tr></thead>
          <tbody>{history.map((h) => (<tr key={h.id}><td className="small">{when(h.startedAt)}</td><td className="small">{when(h.at)}{h.simulated && <span className="muted"> (simulated)</span>}</td><td>{h.provider}</td><td>{h.cycle}</td><td className="small">{h.trigger === "schedule" ? "The schedule" : h.trigger === "test_clock" ? "The schedule, test clock" : h.trigger === "developer_test" ? "A developer's test run" : "You"}</td><td><span className={`badge ${h.status === "ok" ? "ok" : h.status === "error" || h.status === "unavailable" ? "err" : "warn"}`}>{h.status.replace(/_/g, " ")}</span>{h.error && <div className="small muted" style={{ maxWidth: 320 }}>{h.error}</div>}</td><td>{h.found}</td><td>{h.added}</td></tr>))}</tbody>
        </table></div></>}
      </section>

      <section className="card" id="briefs">
        <h2 style={{ marginTop: 0 }}>Briefs</h2>
        <p className="small muted" style={{ maxWidth: 760 }}>A subject is proposed only when discovery found something behind it. It counts as researched when it stands on two sources and one of them is official, a registry record or a paper.</p>
        {board.briefs.length === 0 && <p className="small">No brief yet.</p>}
        {board.briefs.map((x) => { const [label, cls] = BRIEF[x.status] ?? [x.status, ""], src = x.sources as Array<{ title: string; url: string; kind: string }>; return (
          <details key={x.id} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
            <summary><b>{x.title}</b> <span className={`badge ${cls}`}>{label}</span> <span className="small muted">{x.level}, {FORMS[x.form as keyof typeof FORMS] ?? x.form}, {x.platform}{x.series ? `, ${x.series}${x.lessonNumber ? ` lesson ${x.lessonNumber}` : ""}` : ""}{x.breaking ? ", breaking" : ""}{x.simulated ? ", simulated time" : ""}</span></summary>
            <p className="small">{x.why}</p>
            {x.demonstrations && <p className="small"><b>Must show:</b> {x.demonstrations}</p>}
            {x.holdReason && <p className="small"><b>{x.status === "held" ? "Held back:" : "Waiting:"}</b> {x.holdReason}</p>}
            <ul className="small">{src.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> <span className="muted">({FACT[s.kind] ?? s.kind})</span></li>)}</ul>
            {x.status === "researched" && <ProduceBrief id={x.id} />}
            {x.campaignId && <Link href={`/autopilot/${x.campaignId}`}>Open the piece</Link>}
          </details>); })}
      </section>

      <section className="card" id="calendar">
        <h2 style={{ marginTop: 0 }}>The next thirty days</h2>
        <p className="small muted">Times are in {zone}. An empty place stays empty until a researched subject exists for it.</p>
        {byDay.size === 0 && <p className="small">The calendar is made on the director&apos;s first day.</p>}
        <div style={{ overflowX: "auto" }}><table><tbody>{[...byDay.entries()].map(([d, list]) => (
          <tr key={d}><th scope="row" style={{ whiteSpace: "nowrap", verticalAlign: "top" }}>{new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`))}</th>
            <td>{list.map((e) => <div key={e.id} className="small">{new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(e.at)} · {e.platform} {e.language.toUpperCase()} — {e.brief ? <>{e.brief.title} <span className={`badge ${BRIEF[e.brief.status]?.[1] ?? ""}`}>{BRIEF[e.brief.status]?.[0] ?? e.brief.status}</span>{e.brief.breaking && <span className="badge warn">Breaking</span>}</> : <span className="muted">open</span>}{e.note && <div className="muted">{e.note}</div>}</div>)}</td></tr>))}</tbody></table></div>
      </section>

      <section className="card" id="publishing">
        <h2 style={{ marginTop: 0 }}>How far each account may go</h2>
        <p className="small muted" style={{ maxWidth: 760 }}>Whatever you choose, a piece that states the law and a business post always wait for you ({ALWAYS_HUMAN.join(", ")}). An account publishes on its own only when full autopilot is also on for the workspace. “Stop everything” in Autopilot overrides all of this.</p>
        {policies.length === 0 && <p className="small">No account is connected to this workspace. <Link href="/connections">Connect one</Link>.</p>}
        {policies.map((p) => (<div key={p.id} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}><b>{p.displayName}</b> <span className="small muted">{p.provider}</span> <span className={`badge ${p.status}`}>{p.status.replace(/_/g, " ")}</span>
          <PolicyForm accountId={p.id} policy={p.policy} modes={Object.entries(PUBLISH_MODES)} categories={Object.entries(FORMS).filter(([k]) => !(ALWAYS_HUMAN as readonly string[]).includes(k))} /></div>))}
        <h3>Rehearsal</h3>
        <p className="small muted">Goes through the calendar and says what would happen to each piece and why. It sends nothing and schedules nothing.</p>
        <Rehearse brandId={brand.id} />
        {reh?.rows && <div style={{ overflowX: "auto", marginTop: 10 }}><p className="small muted">Last rehearsal: {when(rehearsal!.createdAt)}. Nothing was sent.</p><table>
          <thead><tr><th>Place</th><th>Piece</th><th>Account</th><th>What would happen</th><th>Why</th></tr></thead>
          <tbody>{reh.rows.map((r, i) => { const [label, cls] = ACTION[r.action ?? ""] ?? [r.action ?? "", ""]; return (<tr key={i}><td className="small">{when(r.at ?? null)}<div className="muted">{r.platform} {(r.language ?? "").toUpperCase()}</div></td><td className="small">{r.brief}<div className="muted">{r.category}, {r.level}</div></td><td className="small">{r.account ?? "—"}{r.mode && <div className="muted">{PUBLISH_MODES[r.mode as keyof typeof PUBLISH_MODES]}</div>}</td><td><span className={`badge ${cls}`}>{label}</span></td><td className="small">{r.why}</td></tr>); })}</tbody>
        </table></div>}
      </section>

      <section className="card" id="learning">
        <h2 style={{ marginTop: 0 }}>What it learned</h2>
        <p className="small muted" style={{ maxWidth: 760 }}>Figures are read from the networks one day, three days, a week and a month after a piece goes out, and like is compared with like. Nothing here promises reach. For LinkedIn the aim is qualified enquiries, not impressions.</p>
        {reviews.length === 0 && <p className="small">No figures yet: nothing has been published through the calendar.</p>}
        {reviews.length > 0 && <div style={{ overflowX: "auto" }}><table><thead><tr><th>Checkpoint</th><th>Network</th><th>Figures</th><th>Source</th></tr></thead><tbody>{reviews.slice(0, 16).map((r) => (<tr key={r.id}><td>{r.checkpoint}</td><td>{r.platform} {r.language.toUpperCase()}</td><td className="small">{Object.entries(r.metrics as Record<string, number>).map(([k, v]) => `${k} ${v}`).join(", ")}</td><td className="small">{r.test ? <span className="badge warn">Test data</span> : null} {r.source}</td></tr>))}</tbody></table></div>}
        {weeks.map((w) => { const rep = w.report as { findings?: string[]; note?: string; testData?: boolean; levelsChanged?: boolean; reviews?: number }; return (<div key={w.id} className="small" style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}><b>Week of {w.dayKey}</b>{w.simulated && <span className="muted"> (simulated time)</span>}: {rep.reviews ?? 0} review{rep.reviews === 1 ? "" : "s"} read. {rep.note} {rep.levelsChanged ? "The mix of levels was adjusted." : "The mix of levels was not changed."}{(rep.findings ?? []).length > 0 && <ul>{rep.findings!.map((f) => <li key={f}>{rep.testData ? "[test data] " : ""}{f}</li>)}</ul>}</div>); })}
      </section>

      <section className="card" id="knowledge">
        <h2 style={{ marginTop: 0 }}>What the channel knows</h2>
        <p className="small muted" style={{ maxWidth: 760 }}>{subjects.length} subjects are followed; {withFacts.length} have facts on file. Every fact names its source and its kind. A subject with no fact yet says so: nothing about it is assumed, and no model is called the latest or the best.</p>
        {withFacts.map((s) => (<details key={s.id} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}><summary><b>{s.name}</b> <span className="small muted">{s.kind.replace("_", " ")}, checked {when(s.lastCheckedAt)}</span></summary>
          <ul className="small">{s.facts.map((f) => <li key={f.sourceUrl + f.statement}>{f.statement} <span className="muted">— {FACT[f.kind] ?? f.kind}, <a href={f.sourceUrl} target="_blank" rel="noreferrer">{f.sourceTitle}</a>, read {when(f.observedAt)}</span></li>)}</ul></details>))}
        <p className="small muted">No fact on file yet: {subjects.filter((s) => !s.facts.length).map((s) => s.name).join(", ") || "—"}.</p>
      </section>

      <section className="card" id="experiments">
        <h2 style={{ marginTop: 0 }}>Model comparisons</h2>
        <p className="small muted" style={{ maxWidth: 760 }}>Only what was measured, with how it was measured. Figures are medians of the recorded runs; a figure nobody measured stays empty. No model is called the winner: one task on one machine does not show which is better in general.</p>
        {comparisons.length === 0 && <p className="small">No experiment on file yet.</p>}
        {comparisons.map((cmp) => (<div key={cmp.task} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
          <h3 style={{ margin: "0 0 4px" }}>{cmp.task} <span className={`badge ${cmp.comparable ? "ok" : "warn"}`}>{cmp.comparable ? "Same conditions" : "Conditions differ"}</span></h3>
          <p className="small muted">Prompt: “{cmp.prompt.slice(0, 200)}”</p>
          <div style={{ overflowX: "auto" }}><table>
            <thead><tr><th>Model</th><th>File</th><th>Runs</th><th>Load</th><th>First word</th><th>Tokens a second</th><th>Peak memory</th><th>Tool calls</th><th>Correct</th><th>Measured</th><th>By</th></tr></thead>
            <tbody>{cmp.rows.map((r) => { const n = (v: number | null, unit: string, d = 1) => (v === null ? "—" : `${v.toFixed(d)} ${unit}`); return (<tr key={r.model + r.version + r.measuredAt}><td>{r.model}</td><td className="small">{r.version}<div className="muted">{r.quantisation}{r.fileMb ? `, ${Math.round(r.fileMb)} MB` : ""}</div></td><td>{r.runs}</td><td>{n(r.loadSeconds, "s")}</td><td>{n(r.firstTokenSeconds, "s")}</td><td>{n(r.tokensPerSecond, "", 1)}</td><td>{n(r.peakMemoryMb, "MB", 0)}</td><td>{r.toolCalls === null ? "—" : r.toolCalls}</td><td>{r.correct ?? "—"}</td><td className="small">{r.measuredAt}</td><td className="small">{r.source === "own_test" ? "Our own test" : `Published: ${r.sourceTitle}`}</td></tr>); })}</tbody>
          </table></div>
          <ul className="small">{[...cmp.differences, ...cmp.cautions].map((d) => <li key={d}>{d}</li>)}</ul>
        </div>))}
        <details><summary>Add experiment records</summary><AddExperiments brandId={brand.id} /></details>
      </section>

      <section className="card" id="settings">
        <h2 style={{ marginTop: 0 }}>Rhythm and limits</h2>
        <ContinuousSettings brandId={brand.id} settings={c} />
      </section>

      {testInstall && <section className="card" id="clock">
        <h2 style={{ marginTop: 0 }}>Test clock</h2>
        <p className="small muted" style={{ maxWidth: 760 }}>This is a test installation ({env}). Moving the clock queues the cycles that fall due; they then run through the same job queue as in production, and everything they write is marked as simulated time. This control does not exist in production.</p>
        <TestClock brandId={brand.id} clock={clock.simulated ? clock.now.toISOString() : null} />
      </section>}
    </main>
  );
}
