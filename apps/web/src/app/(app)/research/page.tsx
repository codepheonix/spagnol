import { KIND_LABEL, LEVELS, MIX_KINDS, MODEL_ROLES, PRODUCTION_FORMATS, RECENT_DAYS, analysisLabel, autopilotOf, estimateRoles, inspectedUrls, listProposals, researchBoard, spentThisMonth, type CreativeBrief, type BriefCheck, type Figure, type Kind } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { AddReferenceLink, DiscoverNow } from "@/components/Research";

export const dynamic = "force-dynamic";
export const metadata = { title: "Research board" };

const day = (d: Date | string | null) => (d ? new Date(d).toISOString().slice(0, 10) : "—");
const WHAT: Record<Kind, string> = {
  news: "Official announcements and articles. An article is not proof that anything is trending.",
  social: `Published in the last ${RECENT_DAYS} days, with a public figure from the source. This is the only list a “trending” claim may rest on.`,
  evergreen: `Published more than ${RECENT_DAYS} days ago, with the figures they have today. Useful to learn from; never described as a current trend.`,
  competitor: "What creators you follow published, with the figures their own channel shows.",
  question: "What people are asking. Each one is a tutorial waiting to be made.",
  experiment: "Tests we can run ourselves. A result is written only after the test was run.",
};

export default async function ResearchPage() {
  const user = await requireUser(), brand = await requireBrand(user), a = autopilotOf(brand);
  const [board, proposals, roles, spent] = await Promise.all([researchBoard(brand.id), listProposals(brand.id), estimateRoles(a, Object.keys(MODEL_ROLES)), spentThisMonth(brand.id)]);
  const all = board.flatMap((g) => g.items), inspected = await inspectedUrls(brand.id, all.map((r) => r.url)), byId = new Map(all.map((r) => [r.id, r]));
  const money = (n: number | null) => (n === null ? "—" : n === 0 ? "$0" : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);
  return (
    <main className="page">
      <h1>Research board — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 760 }}>Where ideas come from, kept apart by what they prove. Every figure shows the source that gave it and the day it was read. Nothing here was watched unless it says “File analysed”: the app analyses a file only for footage you uploaded as your own or licensed, in <a href="/viral">Viral Intelligence</a>.</p>
      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Find references</h2>
        <p className="small muted" style={{ maxWidth: 760 }}>{a.sources.length} source{a.sources.length === 1 ? "" : "s"} set for this workspace: Hacker News, GitHub, Hugging Face and YouTube channel feeds, read through their public interfaces without signing in. LinkedIn, Instagram and TikTok offer no permitted way to search other people&apos;s posts, so paste the links you want to learn from.</p>
        <DiscoverNow brandId={brand.id} sources={a.sources.length} />
        <AddReferenceLink brandId={brand.id} kinds={Object.entries(KIND_LABEL)} />
      </section>

      <section className="card" id="proposals" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Creative proposals</h2>
        <p className="small muted" style={{ maxWidth: 760 }}>Each idea is decided before a script is written: the references it rests on, what was seen in them, what we change and what we add. The checks are rules, not a model&apos;s opinion.</p>
        {proposals.length === 0 && <p className="small">No proposal yet.</p>}
        {proposals.map((p) => { const b = p.brief as unknown as CreativeBrief & { review?: { state: string; checks: BriefCheck[] } }, f = PRODUCTION_FORMATS[b.format], st = b.review?.state ?? "held"; return (
          <details key={p.id} style={{ borderTop: "1px solid var(--line, #333)", padding: "12px 0" }}>
            <summary><b>{p.title}</b> <span className={`badge ${st === "ready" ? "ok" : "warn"}`}>{st === "ready" ? "Ready to write" : st === "needs_footage" ? "NEEDS FOOTAGE" : st === "not_built" ? "Format not built" : "Held"}</span> <span className="small muted">— {b.platform} · {f.label} · {MIX_KINDS[b.mix]}{b.series ? ` · ${b.series}` : ""}</span></summary>
            <div className="table-wrap" style={{ marginTop: 8 }}><table><tbody>
              <tr><th style={{ width: 190 }}>What was observed</th><td>{b.observed || "—"}</td></tr>
              <tr><th>Why it matters here</th><td>{b.relevance || "—"}</td></tr>
              <tr><th>What we change</th><td>{b.changed || "—"}</td></tr>
              <tr><th>What we add</th><td>{b.addedValue || "—"}</td></tr>
              <tr><th>Why someone would follow</th><td>{b.whyFollow || "—"}</td></tr>
              <tr><th>English hook</th><td>{b.editions.en?.hook ?? "—"}</td></tr>
              <tr><th>Italian hook</th><td>{b.editions.it?.hook ?? "—"}</td></tr>
            </tbody></table></div>
            <p className="small" style={{ margin: "10px 0 4px" }}><b>References used</b></p>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{b.references.map((id) => { const r = byId.get(id); return r ? <li key={id}><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a> <span className="muted">— {KIND_LABEL[r.kind as Kind] ?? r.kind}, {r.creator ?? "creator not given"}, published {day(r.publishedAt)}</span></li> : <li key={id} className="muted">A reference that is no longer on file.</li>; })}</ul>
            {b.evidence.length > 0 && <><p className="small" style={{ margin: "10px 0 4px" }}><b>Measured for this piece</b></p><ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{b.evidence.map((e, i) => <li key={i}>{e.claim}{e.value ? `: ${e.value}` : ""} <span className="muted">— {e.method}, {e.measuredAt.slice(0, 10)}</span></li>)}</ul></>}
            <p className="small" style={{ margin: "10px 0 4px" }}><b>Checks</b></p>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{(b.review?.checks ?? []).map((c) => <li key={c.rule}><span className={`badge ${c.ok ? "ok" : "warn"}`}>{c.ok ? "Passed" : "Held"}</span> <b>{c.rule}.</b> {c.detail}</li>)}</ul>
          </details>); })}
      </section>

      {board.map((g) => (
        <section className="card" key={g.kind} id={g.kind} style={{ marginTop: 16 }}>
          <h2 style={{ marginTop: 0 }}>{g.label} <span className="small muted">({g.items.length})</span></h2>
          <p className="small muted" style={{ maxWidth: 760 }}>{WHAT[g.kind]}</p>
          {g.items.length === 0 ? <p className="small">Nothing on file.</p> : <div className="table-wrap"><table><thead><tr><th>Reference</th><th>Creator</th><th>Published</th><th>Found</th><th>Public figures</th><th>Rights</th><th>Read as</th></tr></thead><tbody>
            {g.items.slice(0, 40).map((r) => { const figs = (r.figures as Figure[] | null) ?? []; return (
              <tr key={r.id}>
                <td><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a><div className="small muted">{r.platform}{r.language ? ` · ${r.language}` : ""}{r.durationSeconds ? ` · ${r.durationSeconds} s` : ""}{r.subject ? ` · ${r.subject}` : ""}</div>{r.adaptation ? <div className="small">{r.adaptation}</div> : null}</td>
                <td>{r.creator ?? "—"}</td><td>{day(r.publishedAt)}</td><td>{day(r.discoveredAt)}</td>
                <td>{figs.length ? figs.map((f) => <div key={f.name}>{f.value.toLocaleString("en")} {f.name}<div className="small muted">{f.source}, read {day(f.observedAt)}</div></div>) : "—"}</td>
                <td className="small" style={{ maxWidth: 240 }}><span className={`badge ${r.rightsUse === "reference" ? "" : "ok"}`}>{r.rightsUse === "reference" ? "Link and learn" : r.rightsUse === "reuse" ? "Licence allows reuse" : "Yours"}</span><div className="muted">{r.rights ?? "—"}</div></td>
                <td className="small">{analysisLabel(inspected.has(r.url))}</td>
              </tr>); })}
          </tbody></table></div>}
          {g.items.length > 40 && <p className="small muted">Showing the 40 most recent of {g.items.length}.</p>}
        </section>))}

      <section className="card" id="models" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Which model does each job</h2>
        <p className="small muted" style={{ maxWidth: 760 }}>The app runs in the cloud and keeps working with every personal computer switched off. A paid model is used only when you approved its provider and the monthly limit has room; when the first choice fails, the next one is tried. This month: {money(spent)} used of a {money(a.maxSpendUsd)} limit. Falling back from a free model to a paid one is {a.paidFallback ? "allowed" : "switched off"}. Change the choices in <a href="/autopilot#models">Autopilot</a>.</p>
        <div className="table-wrap"><table><thead><tr><th>Job</th><th>Tried in this order</th><th>One typical answer</th><th>Allowed today</th></tr></thead><tbody>
          {roles.map((r) => <tr key={r.role}><td>{MODEL_ROLES[r.role as keyof typeof MODEL_ROLES]}</td>
            <td>{r.choices.length ? r.choices.map((c, i) => <div key={i}>{i + 1}. {c.provider === "local" ? "A worker's model" : c.provider}: {c.model}</div>) : <span className="muted">No provider chosen yet</span>}</td>
            <td>{r.choices.map((c, i) => <div key={i}>{money(c.estimateUsd)}{c.priceSource ? <div className="small muted">{c.priceSource}</div> : c.estimateUsd === null ? <div className="small muted">Price not known</div> : null}</div>)}</td>
            <td className="small">{r.choices.map((c, i) => <div key={i}>{c.blocked ? <><span className="badge warn">No</span> {c.blocked}</> : <span className="badge ok">Yes</span>}</div>)}</td></tr>)}
        </tbody></table></div>
        <p className="small muted" style={{ marginTop: 10 }}>Automation level: {a.level} — {LEVELS[a.level]}. Real publishing stays switched off in this build.</p>
      </section>
    </main>
  );
}
