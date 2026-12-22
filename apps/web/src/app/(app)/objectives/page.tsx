import { INTENTS, listLeads, objectiveBoards } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { LeadRow, ScanInbox } from "@/components/Autopilot";

export const dynamic = "force-dynamic";
export const metadata = { title: "Objectives" };

export default async function ObjectivesPage() {
  const user = await requireUser(), brand = await requireBrand(user);
  const [boards, leads] = await Promise.all([objectiveBoards(user.id, brand.id), listLeads(user.id, brand.id)]);
  return (
    <main className="page">
      <h1>Objectives — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 720 }}>Each platform is judged by what you use it for, over the last 28 days. A dash means the number was never collected: it is not a zero. Change what a platform is for in <a href="/autopilot">Autopilot</a>.</p>
      {boards.map((b) => (
        <section className="card" key={b.platform} style={{ marginTop: 16 }}>
          <h2 style={{ marginTop: 0 }}>{b.label}: {b.objective}</h2>
          <p className="small muted" style={{ maxWidth: 720 }}>{b.aim} {b.accounts ? `${b.accounts} account${b.accounts === 1 ? "" : "s"} connected.` : "No account connected."}</p>
          <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
            {b.tiles.map((t) => <div key={t.key} style={{ minWidth: 150, flex: "1 1 150px" }}><div style={{ fontSize: 28, fontWeight: 700 }}>{t.value === null ? "—" : t.key === "revenue" ? `€ ${t.value.toLocaleString("en")}` : t.value.toLocaleString("en")}</div><div className="small">{t.label}</div><div className="small muted">{t.source}</div></div>)}
          </div>
        </section>
      ))}
      <section className="card" id="leads" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Leads</h2>
        <p className="small muted" style={{ maxWidth: 720 }}>Messages that ask about buying, found by fixed rules (for example &quot;Quanto costa?&quot; or &quot;Can you automate my business?&quot;). The suggested reply uses only your approved knowledge and prices; you send it yourself from the inbox. Which post a lead came from is shown only when the platform reports it.</p>
        <ScanInbox brandId={brand.id} />
        {leads.length === 0 ? <p className="muted">No leads recorded yet.</p> : <div className="table-wrap" style={{ marginTop: 10 }}><table><thead><tr><th>When</th><th>Where</th><th>Asked</th><th>Message</th><th>Suggested reply</th><th>Stage</th></tr></thead><tbody>
          {leads.map((l) => <tr key={l.id}><td>{l.createdAt.toISOString().slice(0, 10)}</td><td>{l.platform}</td><td>{INTENTS[l.intent as keyof typeof INTENTS] ?? l.intent}</td><td className="small">{l.excerpt}</td><td className="small">{l.suggestedReply ?? "—"}</td><td><LeadRow id={l.id} stage={l.stage} value={l.valueCents === null ? null : l.valueCents / 100} /></td></tr>)}
        </tbody></table></div>}
      </section>
    </main>
  );
}
