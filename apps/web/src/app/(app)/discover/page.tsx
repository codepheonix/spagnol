import Link from "next/link";
import { INTEGRATION_STATES, getYoutubeKey, integrationsBoard, listReferences } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { PasteLink, ReferenceCard, SearchTrends, type RefCard } from "@/components/Flow";

export const dynamic = "force-dynamic";
export const metadata = { title: "Discover Trends" };

type M = { views?: number; likes?: number; comments?: number; publishedAt?: string } | null;
export default async function DiscoverPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await requireUser(), brand = await requireBrand(user), sp = await searchParams;
  const [rows, key, board] = await Promise.all([listReferences(user.id, brand.id), getYoutubeKey(), integrationsBoard(brand.id)]);
  const card = (r: (typeof rows)[number]): RefCard => { const m = r.metrics as M; return { id: r.id, platform: r.platform, url: r.url, externalId: r.externalId, title: r.title, author: r.author, publishedAt: m?.publishedAt ?? null, ...(m ? { views: m.views ?? null, likes: m.likes ?? null, comments: m.comments ?? null, source: r.metricsSource } : {}) }; };
  const shown = sp.show ? rows.find((r) => r.id === sp.show) : null;
  const sources = [["instagram", "Instagram"], ["tiktok", "TikTok"], ["reddit", "Reddit"]].map(([id, label]) => { const b = board.find((x) => x.id === id); return { id: id!, label: label!, state: b ? INTEGRATION_STATES[b.integration].label : "Unavailable", why: b?.needs ?? b?.lastError ?? null }; });
  return (
    <main className="page">
      <h1>Discover Trends</h1>
      <p className="lead" style={{ maxWidth: 720 }}>Find a video that works, look at it, then make your own version. Nothing is generated until you choose a reference.</p>
      <ol className="row small muted" style={{ gap: 18, listStyle: "none", padding: 0, flexWrap: "wrap" }}><li><b>1. Discover</b></li><li>2. <Link href="/create">Generate</Link></li><li>3. <Link href="/edit">Edit</Link></li><li>4. <Link href="/publish">Publish</Link></li></ol>
      <section className="card" style={{ marginTop: 12 }}><PasteLink brandId={brand.id} /></section>
      {shown && <section style={{ marginTop: 16, maxWidth: 560 }}><h2 style={{ marginBottom: 8 }}>The video you pasted</h2><ReferenceCard brandId={brand.id} r={card(shown)} saved /></section>}
      <section className="card" style={{ marginTop: 16 }}><h2 style={{ marginTop: 0 }}>Search automatically</h2><SearchTrends brandId={brand.id} youtube={Boolean(key)} sources={sources} /></section>
      <h2 style={{ marginTop: 28 }}>Saved references ({rows.length})</h2>
      {!rows.length ? <p className="muted">Nothing saved yet. Paste a link above, or search and press Save reference.</p> :
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14 }}>{rows.slice(0, 24).map((r) => <ReferenceCard key={r.id} brandId={brand.id} r={card(r)} saved />)}</div>}
      <p className="small muted" style={{ marginTop: 16 }}>To have a video&apos;s shots, pace and speech measured, add a file you own or have licensed in <Link href="/viral">Reference analysis</Link>.</p>
    </main>
  );
}
