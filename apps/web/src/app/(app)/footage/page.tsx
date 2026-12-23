import { generatorStatus, listClips, listGenerations, stockStatus } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { MakeClip } from "@/components/Generators";
import { AddClip, ClipGrid, StockSearch } from "@/components/Footage";

export const dynamic = "force-dynamic";
export const metadata = { title: "Footage" };

export default async function FootagePage() {
  const user = await requireUser(), brand = await requireBrand(user);
  const [clips, sources, gen, made] = await Promise.all([listClips(user.id, brand.id), stockStatus(), generatorStatus(), listGenerations(user.id, brand.id)]);
  return (
    <main className="page">
      <h1>Footage — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 680 }}>Real clips for your videos. The script writer sees what each one shows and places it where the narrator talks about it.</p>
      <AddClip brandId={brand.id} />
      <StockSearch brandId={brand.id} sources={sources} />
      <MakeClip brandId={brand.id} status={gen} recent={made.map((g) => ({ id: g.id, provider: g.provider, model: g.model, prompt: g.prompt, seconds: g.seconds, estimateUsd: g.estimateUsd, costUsd: g.costUsd, status: g.status, error: g.error, createdAt: g.createdAt.toISOString() }))} />
      <h2 style={{ marginTop: 28 }}>Your clips ({clips.length})</h2>
      {clips.length ? <ClipGrid clips={clips.map((c) => ({ id: c.id, mediaId: c.mediaId, source: c.source, shows: c.shows, steps: Array.isArray((c.steps as { steps?: unknown[] } | null)?.steps) ? (c.steps as { steps: unknown[] }).steps.length : 0, seconds: c.seconds, author: c.author, sourceUrl: c.sourceUrl, licence: c.licence, creditRequired: c.creditRequired }))} /> : <p className="muted">No clips yet. Add one above.</p>}
    </main>
  );
}
