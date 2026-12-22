import { MODEL_ROLES, AGENTS, AGENT_PLATFORMS, AI_PROVIDERS, FORMATS, OBJECTIVES, autopilotOf, getAiConfig, listCampaigns } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { AutopilotPanel } from "@/components/Autopilot";

export const dynamic = "force-dynamic";
export const metadata = { title: "Autopilot" };
const STATE: Record<string, string> = { planning: "Planning", writing: "Writing", producing: "Producing the files", review: "Ready for your review", failed: "Stopped with an error", stopped: "Stopped by you" };

export default async function AutopilotPage() {
  const user = await requireUser(), brand = await requireBrand(user), a = autopilotOf(brand);
  const [campaigns, ai] = await Promise.all([listCampaigns(user.id, brand.id), getAiConfig()]);
  const running = campaigns.some((c) => ["planning", "writing", "producing"].includes(c.status));
  return (
    <main className="page">
      <h1>Autopilot — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 720 }}>One instruction, a whole week: the <a href="/director">AI Brain</a> plans it, each platform&apos;s agent writes its own piece, quality control checks it, and you approve.</p>
      <AutopilotPanel brandId={brand.id} settings={{ ...a, fullSince: a.fullSince ?? null, stoppedAt: a.stoppedAt ?? null }} running={running} roles={Object.entries(MODEL_ROLES)} aiLabel={ai ? (ai.provider === "local" ? `a worker's own model (${ai.model})` : `${ai.provider} (${ai.model})`) : null}
        platforms={AGENT_PLATFORMS.map((p) => [p, AGENTS[p].label.replace(" agent", "")])} formats={Object.fromEntries(AGENT_PLATFORMS.map((p) => [p, AGENTS[p].formats.map((f) => [f, FORMATS[f].label] as [string, string])]))}
        objectives={Object.entries(OBJECTIVES).map(([k, v]) => [k, v.label])} defaults={Object.fromEntries(AGENT_PLATFORMS.map((p) => [p, AGENTS[p].objective]))} providers={AI_PROVIDERS} />
      <h2 style={{ marginTop: 28 }}>Campaigns</h2>
      {campaigns.length === 0 ? <p className="muted">No campaign yet.</p> : <div className="table-wrap"><table><thead><tr><th>Week of</th><th>Instruction</th><th>State</th><th>Pieces</th><th></th></tr></thead><tbody>
        {campaigns.map((c) => <tr key={c.id}><td>{c.weekOf.toISOString().slice(0, 10)}</td><td className="small">{c.instruction.slice(0, 110)}</td><td>{STATE[c.status] ?? c.status}{c.error ? <div className="small muted">{c.error.slice(0, 160)}</div> : null}</td><td>{c.items.filter((i) => ["ready", "approved", "scheduled"].includes(i.status)).length} ready of {c.items.length}</td><td><a href={`/autopilot/${c.id}`}>Open</a></td></tr>)}
      </tbody></table></div>}
    </main>
  );
}
