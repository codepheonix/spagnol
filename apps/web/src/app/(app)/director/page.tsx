import { AGENTS, AGENT_PLATFORMS, FORMATS, KNOWLEDGE, LEGAL_KINDS, legalClaimSchema, MEMORY_KINDS, MODEL_ROLES, NOT_BUILT, OBJECTIVES, autopilotOf, capabilityMatrix, getAiConfig, latestResearch, listKnowledge, listMemory, objectiveOf } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { KnowledgeBoard, MemoryBoard, ResearchNow } from "@/components/Brain";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI Brain" };

export default async function DirectorPage() {
  const user = await requireUser(), brand = await requireBrand(user), a = autopilotOf(brand);
  const [knowledge, memories, research, routes, ai] = await Promise.all([listKnowledge(user.id, brand.id), listMemory(user.id, brand.id), latestResearch(brand.id, 30), capabilityMatrix(brand.id), getAiConfig()]);
  const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "—");
  return (
    <main className="page">
      <h1>AI Brain — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 720 }}>The marketing director of this workspace. It knows the business from what you approve here, remembers what worked and what you rejected, reads the sources you allow every day, and plans each week in <a href="/autopilot">Autopilot</a>.</p>
      <KnowledgeBoard brandId={brand.id} hasSite={Boolean(brand.websiteUrl)} categories={Object.entries(KNOWLEDGE)} legalKinds={Object.entries(LEGAL_KINDS)} items={knowledge.map((k) => { const d = k.data as { price?: number; currency?: string; unit?: string; hex?: string }, law = k.category === "legal" ? legalClaimSchema.safeParse(k.data) : null; return { legal: law?.success ? law.data : null, id: k.id, category: k.category, title: k.title, body: k.body, sourceUrl: k.sourceUrl, origin: k.origin, approved: k.status === "approved", price: d.price ?? null, currency: d.currency ?? null, unit: d.unit ?? null, hex: d.hex ?? null }; })} />
      <MemoryBoard brandId={brand.id} kinds={Object.entries(MEMORY_KINDS)} memories={memories.map((m) => ({ id: m.id, kind: m.kind, text: m.text, at: day(m.createdAt) }))} />

      <section className="card" id="research" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Daily research</h2>
        <p className="small muted" style={{ maxWidth: 720 }}>From the feeds you list in Autopilot, and from Hacker News through its official interface. Only titles and descriptions are read: nothing here was watched. Engagement is shown only when the source itself gives it.</p>
        <ResearchNow brandId={brand.id} feeds={a.feeds.length} />
        {research.length > 0 && <div className="table-wrap" style={{ marginTop: 10 }}><table><thead><tr><th>Found</th><th>Source</th><th>Published</th><th>Discovered</th><th>Engagement</th><th>Matches pillar</th><th>Read as</th></tr></thead><tbody>
          {research.map((r) => <tr key={r.id}><td><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a>{r.adaptation ? <div className="small muted">{r.adaptation}</div> : null}</td><td>{r.source}<div className="small muted">{r.reliability}</div></td><td>{day(r.publishedAt)}</td><td>{day(r.discoveredAt)}</td><td>{r.engagement ? Object.entries(r.engagement as Record<string, number>).map(([k, v]) => `${v} ${k}`).join(", ") : "—"}</td><td>{r.subject ?? "—"}</td><td>{r.analysis === "watched" ? "Video watched" : "Title and description"}</td></tr>)}
        </tbody></table></div>}
      </section>

      <section className="card" id="agents" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Platform agents</h2>
        <p className="small muted" style={{ maxWidth: 720 }}>Six different editors. Each has its own purpose, voice and formats. &quot;Publish&quot; means a connected account can post that format directly; &quot;Export&quot; means the files and text are prepared for you to post by hand.</p>
        {AGENT_PLATFORMS.map((p) => { const g = AGENTS[p], o = OBJECTIVES[objectiveOf(a.objectives, p)]; return (
          <details key={p} style={{ borderTop: "1px solid var(--line, #333)", padding: "10px 0" }}>
            <summary><b>{g.label}</b> <span className="small muted">— {o.label}</span></summary>
            <p className="small" style={{ margin: "6px 0" }}>{g.voice}</p>
            <p className="small muted" style={{ margin: "6px 0" }}>Makes: {g.makes.join("; ")}. Never: {g.avoids.join("; ")}.</p>
            <div className="table-wrap"><table><thead><tr><th>Format</th><th>Route</th><th>Why</th></tr></thead><tbody>
              {routes.filter((r) => r.platform === p).map((r) => <tr key={r.format}><td>{FORMATS[r.format].label}</td><td><span className={`badge ${r.route === "publish" ? "ok" : ""}`}>{r.route === "publish" ? "Publish" : "Export"}</span></td><td className="small">{r.why}</td></tr>)}
            </tbody></table></div>
          </details>); })}
        <p className="small muted" style={{ marginTop: 10 }}>Not available yet: {NOT_BUILT.join("; ")}.</p>
      </section>

      <section className="card" id="models" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Models</h2>
        <p className="small muted" style={{ maxWidth: 720 }}>Which model does which job. A model never approves its own facts: quality control uses your approved knowledge and fixed rules. Change the models in <a href="/autopilot#models">Autopilot</a>.</p>
        <div className="table-wrap"><table><thead><tr><th>Job</th><th>Model</th></tr></thead><tbody>
          {Object.entries(MODEL_ROLES).map(([k, label]) => { const r = a.routes[k]; const text = k === "voice" ? "Kokoro, on a worker (no charge per use)" : k === "video" ? "Paid AI video services, off unless you turn one on in Settings" : k === "image" ? "Not available yet. Graphics are drawn by the design studio, not generated." : k === "video_understanding" ? "Not available yet. Reference videos are measured (cuts, sound, words), not understood by a model." : k === "italian_review" || k === "qa" ? (r ? `${r.provider === "local" ? "On a worker" : "Your provider"}: ${r.model}` : "No second model set. Quality control uses rules and your approved knowledge.") : r ? `${r.provider === "local" ? "On a worker" : "Your provider"}: ${r.model}` : ai ? `${ai.provider === "local" ? "On a worker" : ai.provider}: ${ai.model}` : "No AI provider chosen yet"; return <tr key={k}><td>{label}</td><td className="small">{text}</td></tr>; })}
        </tbody></table></div>
      </section>
    </main>
  );
}
