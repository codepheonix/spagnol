/**
 * Optional AI assistance (OpenRouter-compatible chat completions). Only produces DRAFTS the
 * owner reviews; it never publishes or messages anyone by itself.
 */
import { getAiConfig } from "./settings";
import { complete } from "./ai-providers";
import { AppError } from "./connections";

export interface DraftRequest {
  brandName: string;
  /** Workspace profile, all optional. Nothing about any particular company is built into the prompt. */
  industry?: string | null;
  description?: string | null;
  brandVoice?: string | null;
  targetAudience?: string | null;
  brief: string;
  platform: string;
  language: "it" | "en";
  tone?: string;
  maxLength?: number;
  hashtags?: boolean;
}

export async function generateDraft(input: DraftRequest): Promise<{ text: string; model: string }> {
  const cfg = await getAiConfig();
  if (!cfg) throw new AppError("AI is not configured (Settings → AI API key).", 412, "ai_not_configured");
  const profile = [
    input.industry ? `Industry: ${input.industry}.` : "",
    input.description ? `About: ${input.description}` : "",
    input.brandVoice ? `Voice: ${input.brandVoice}` : "",
    input.targetAudience ? `Audience: ${input.targetAudience}` : "",
  ].filter(Boolean).join(" ");
  const system = `You write social media posts for ${input.brandName}. ${profile} Use only what is stated here and in the brief; do not invent facts, prices or claims. Write in ${input.language === "it" ? "Italian" : "English"} for ${input.platform}. ${input.tone ? `Tone: ${input.tone}.` : ""} Keep under ${input.maxLength ?? 2200} characters. ${input.hashtags ? "Add 3–8 relevant hashtags at the end." : "No hashtags."} Return only the post text.`;
  const text = await complete(cfg, { system, user: input.brief, maxTokens: 800 });
  return { text, model: cfg.model };
}
