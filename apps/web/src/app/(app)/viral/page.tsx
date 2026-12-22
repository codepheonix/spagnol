import { DISCOVERY, getYoutubeKey, listReferences } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { AddReference, Discover, References, type RefView } from "@/components/Viral";

export const dynamic = "force-dynamic";
export const metadata = { title: "Viral Intelligence" };

export default async function ViralPage() {
  const user = await requireUser();
  const brand = await requireBrand(user);
  const [rows, key] = await Promise.all([listReferences(user.id, brand.id), getYoutubeKey()]);
  const refs = rows.map((r) => ({ id: r.id, platform: r.platform, url: r.url, title: r.title, author: r.author, rights: r.rights, status: r.status, error: r.error, inspiration: r.inspiration, hasFile: Boolean(r.mediaId), sheetMediaId: r.sheetMediaId, metrics: r.metrics, metricsSource: r.metricsSource, metricsAt: r.metricsAt?.toISOString() ?? null, score: r.score, analysis: r.analysis })) as unknown as RefView[];
  return (
    <main className="page">
      <h1>Viral Intelligence — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 680 }}>Collect videos that work, see how they are built, and make original ones with the same pace. A new video takes a reference&apos;s timing only, never its words, voice, pictures or music.</p>
      <AddReference brandId={brand.id} />
      <div className="card" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Find videos</h2>
        <Discover brandId={brand.id} configured={Boolean(key)} />
        <ul className="small muted" style={{ paddingLeft: 18, marginBottom: 0 }}>{DISCOVERY.filter((d) => d.platform !== "youtube").map((d) => <li key={d.platform}><b>{d.label}:</b> {d.detail}</li>)}</ul>
      </div>
      <h2 style={{ marginTop: 28 }}>References ({refs.length})</h2>
      {!refs.length && <p className="muted">Nothing saved yet. Paste a link or add a video above.</p>}
      <References refs={refs} />
    </main>
  );
}
