import Link from "next/link";
import { prisma } from "@sm/db";
import { requireBrand, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit" };

const STATE: Record<string, string> = { planning: "Being planned", writing: "Being written", producing: "Videos being made", review: "Ready for you", approved: "Approved", failed: "Stopped with an error", stopped: "Stopped", done: "Finished" };
export default async function EditPage() {
  const user = await requireUser(), brand = await requireBrand(user);
  const rows = await prisma.campaign.findMany({ where: { brandId: brand.id }, orderBy: { createdAt: "desc" }, take: 30, include: { items: { select: { status: true, format: true, language: true } } } });
  return (
    <main className="page">
      <h1>Edit — {brand.name}</h1>
      <ol className="row small muted" style={{ gap: 18, listStyle: "none", padding: 0, flexWrap: "wrap" }}><li>1. <Link href="/discover">Discover</Link></li><li>2. <Link href="/create">Generate</Link></li><li><b>3. Edit</b></li><li>4. <Link href="/publish">Publish</Link></li></ol>
      <p className="lead" style={{ maxWidth: 720 }}>Everything you generated. Open one to play it, tell AI what to change, edit the words, compare versions or bring an earlier one back.</p>
      {!rows.length ? <p className="msg" role="status">Nothing has been generated yet. <Link href="/discover">Choose a reference</Link> to start.</p> :
        <div style={{ display: "grid", gap: 12 }}>{rows.map((c) => { const n = (s: string) => c.items.filter((i) => i.status === s).length, ready = n("ready") + n("approved"); return (
          <section key={c.id} className="card">
            <div className="row" style={{ justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><b style={{ flex: "1 1 320px" }}>{c.instruction.slice(0, 180)}{c.instruction.length > 180 ? "…" : ""}</b><span className={`badge ${c.status === "review" ? "ok" : c.status === "failed" ? "err" : ""}`}>{STATE[c.status] ?? c.status}</span></div>
            <p className="small muted" style={{ margin: "6px 0 10px" }}>{c.createdAt.toLocaleString("en-GB", { timeZone: brand.timezone || "Europe/Rome" })} · {c.items.length} piece{c.items.length === 1 ? "" : "s"}{c.items.length ? `: ${ready} ready, ${n("held")} held back, ${n("scheduled") + n("published")} scheduled or published` : ""}{c.error ? ` · ${c.error.slice(0, 160)}` : ""}</p>
            <Link className="btn primary" href={`/autopilot/${c.id}`}>Open and edit</Link>
          </section>); })}</div>}
    </main>
  );
}
