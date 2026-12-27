import Link from "next/link";
import { capabilityBoard, getYoutubeKey, listReferences, tiktokConnected, watchedOf } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { PasteLink, ReferenceCard, type RefCard } from "@/components/Flow";
import { CapabilityTable, Trends } from "@/components/Trends";

export const dynamic = "force-dynamic";
export const metadata = { title: "Discover Trends" };

type M = { views?: number; likes?: number; comments?: number; publishedAt?: string } | null;
export default async function DiscoverPage({ searchParams }: { searchParams: Promise<{ show?: string; tiktok?: string; tools?: string; error?: string }> }) {
  const user = await requireUser(), brand = await requireBrand(user), sp = await searchParams;
  const [rows, key, tiktok, board] = await Promise.all([listReferences(user.id, brand.id), getYoutubeKey(), tiktokConnected(brand.id), capabilityBoard(brand.id)]);
  const card = (r: (typeof rows)[number]): RefCard => { const m = r.metrics as M; return { id: r.id, platform: r.platform, url: r.url, externalId: r.externalId, title: r.title, author: r.author, publishedAt: m?.publishedAt ?? null, watch: r.status === "queued" || r.status === "analysing" ? r.status : r.status === "failed" ? "failed" : watchedOf(r) ? "watched" : "none", watchError: r.error, ...(m ? { views: m.views ?? null, likes: m.likes ?? null, comments: m.comments ?? null, source: r.metricsSource } : {}) }; };
  const shown = sp.show ? rows.find((r) => r.id === sp.show) : null;
  return (
    <main className="page">
      <h1>Discover Trends</h1>
      <p className="lead" style={{ maxWidth: 720 }}>Find what works on each network, have it analysed, then make your own version. Nothing is generated until you choose.</p>
      <ol className="row small muted" style={{ gap: 18, listStyle: "none", padding: 0, flexWrap: "wrap" }}><li><b>1. Discover</b></li><li>2. <Link href="/create">Generate</Link></li><li>3. <Link href="/edit">Edit</Link></li><li>4. <Link href="/publish">Publish</Link></li></ol>
      {sp.tiktok === "connected" && <div className="msg ok" role="status">TikTok is connected. It offers this account {sp.tools ?? "0"} tools; iGerald uses only the ones that read trends and your own figures.</div>}
      {sp.tiktok === "error" && <div className="msg err" role="alert">TikTok was not connected: {sp.error}</div>}
      <Trends brandId={brand.id} saved={rows.slice(0, 48).map(card)} youtube={Boolean(key)} tiktok={tiktok} first="all" />
      <section className="card" style={{ marginTop: 16 }}><PasteLink brandId={brand.id} /></section>
      {shown && <section style={{ marginTop: 16, maxWidth: 560 }}><h2 style={{ marginBottom: 8 }}>The link you pasted</h2><ReferenceCard brandId={brand.id} r={card(shown)} saved /></section>}
      <CapabilityTable rows={board} />
    </main>
  );
}
