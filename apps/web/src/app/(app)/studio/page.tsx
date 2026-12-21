import { getAiConfig } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { StudioComposer } from "@/components/Studio";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI Video Studio" };

export default async function StudioPage() {
  const user = await requireUser();
  const brand = await requireBrand(user);
  const ai = await getAiConfig();
  return (
    <main className="page">
      <h1>AI Video Studio — {brand.name}</h1>
      <p className="muted" style={{ maxWidth: 680 }}>Describe the video in plain words. iGerald writes several versions (hook, scenes, subtitles, call to action, captions and hashtags), renders each as a real MP4 and puts them in the <a href="/approvals">Approval Centre</a>. Nothing is posted until you approve one.</p>
      <StudioComposer brandId={brand.id} aiReady={Boolean(ai?.model)} aiLabel={ai?.model ? `${ai.provider === "anthropic" ? "Claude" : ai.provider} (${ai.model})` : "your AI provider"} />
    </main>
  );
}
