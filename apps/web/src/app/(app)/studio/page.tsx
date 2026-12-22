import { prisma } from "@sm/db";
import { getAiConfig, getYoutubeKey, listWorkers } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { StudioComposer } from "@/components/Studio";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI Video Studio" };

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ reference?: string; variants?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const brand = await requireBrand(user);
  const [ai, workers, yt, ref] = await Promise.all([getAiConfig(), listWorkers(user.id), getYoutubeKey(), sp.reference ? prisma.videoReference.findFirst({ where: { id: sp.reference, brandId: brand.id, status: "analysed" } }) : null]);
  const s = (ref?.analysis as { structure?: { seconds: number; shots: number } } | null)?.structure;
  return (
    <main className="page">
      <h1>AI Video Studio — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 680 }}>Describe the video in plain words. iGerald writes several versions, makes each as a real video and puts them in the <a href="/approvals">Approval Centre</a>. Nothing is posted until you approve one.</p>
      <StudioComposer brandId={brand.id} computer={workers.some((w) => w.online) ? "online" : workers.length ? "offline" : "none"} youtube={Boolean(yt)} reference={ref && s ? { id: ref.id, title: ref.title, seconds: s.seconds, shots: s.shots } : null} startVariants={sp.variants === "3" ? 3 : 1} aiFree={ai?.provider === "local"} aiReady={Boolean(ai?.model)} aiLabel={ai?.model ? `${ai.provider === "anthropic" ? "Claude" : ai.provider === "openai" ? "OpenAI" : ai.provider === "openrouter" ? "OpenRouter" : ai.provider === "local" ? "the model on your computer" : "your AI server"} (${ai.model})` : "your AI provider"} />
    </main>
  );
}
