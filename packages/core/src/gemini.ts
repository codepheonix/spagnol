/**
 * Google Gemini on its free tier: writing, and watching public YouTube videos.
 *
 * Google charges a key only when its project has billing. The API does not say which kind a key is, so the owner
 * confirms it when saving the key; without that the key is not used. On the free tier Google may use what is sent to
 * improve its products, and the screen says so.
 * No model name is written here as the newest: the models are read from Google, and the newest stable Flash model is
 * proposed, because Flash is the family Google's price list offers without charge. The owner can choose another.
 */
import { http } from "@sm/integrations";
import { AppError } from "./connections";
import { audit } from "./audit";
import { getSecretSetting, getSetting, setSecretSetting, setSetting } from "./settings";

export const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta";
const KEY = "ai.key.gemini", MODEL = "ai.gemini";
type Saved = { model: string; noBilling: boolean };

/** The key and model, or null when no key is saved or the owner has not confirmed that it cannot cost money. */
export async function geminiSettings(): Promise<{ key: string; model: string } | null> {
  const [key, s] = await Promise.all([getSecretSetting(KEY), getSetting<Saved>(MODEL)]);
  return key && s?.noBilling && s.model ? { key, model: s.model } : null;
}
export async function geminiState(): Promise<{ saved: boolean; model: string | null; noBilling: boolean }> {
  const [key, s] = await Promise.all([getSecretSetting(KEY), getSetting<Saved>(MODEL)]);
  return { saved: Boolean(key), model: s?.model ?? null, noBilling: Boolean(s?.noBilling) };
}

/** What Google answered, in words the owner can act on. */
export function geminiError(status: number, data: unknown): AppError {
  const e = (data as { error?: { message?: string; status?: string; details?: Array<Record<string, unknown>> } } | null)?.error, msg = (e?.message ?? `error ${status}`).replace(/\s+/g, " ").slice(0, 300);
  if (status === 429) {
    const quota = (e?.details ?? []).flatMap((d) => (d.violations as Array<{ quotaId?: string }> | undefined) ?? []).map((v) => v.quotaId ?? "").join(" ");
    return new AppError(/PerDay/i.test(quota) ? "Gemini's free requests for today are used up. They start again at midnight Pacific time." : `Gemini's free limit was reached for the moment: ${msg}`, 429, "gemini_limit");
  }
  if (status === 401 || status === 403 || /API key/i.test(msg)) return new AppError(`Google refused the request: ${msg}`, 422, "gemini_refused");
  if (status === 404) return new AppError(`Google does not offer this model to your key: ${msg}`, 422, "gemini_model");
  return new AppError(`Gemini: ${msg}`, status >= 500 ? 502 : 422, "gemini_error");
}

/** Flash models that write text, newest first. Read from Google with the key. */
export async function geminiModels(key: string): Promise<string[]> {
  const r = await http<{ models?: Array<{ name: string; supportedGenerationMethods?: string[] }>; error?: { message?: string } }>(`${GEMINI_API}/models?pageSize=1000`, { headers: { "x-goog-api-key": key }, timeoutMs: 20_000 });
  if (r.status !== 200) throw geminiError(r.status, r.data);
  return pickFlash((r.data.models ?? []).filter((m) => m.supportedGenerationMethods?.includes("generateContent")).map((m) => m.name.replace(/^models\//, "")));
}
/** Plain "gemini-<version>-flash" first by version, then its lighter sibling. Previews and special-purpose models are left out. */
export function pickFlash(ids: string[]): string[] {
  const rows = ids.map((id) => ({ id, m: /^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$/.exec(id) })).filter((x) => x.m).map((x) => ({ id: x.id, v: Number(x.m![1]), lite: Boolean(x.m![2]) }));
  return rows.sort((a, b) => Number(a.lite) - Number(b.lite) || b.v - a.v).map((x) => x.id);
}

/** Saves the key after Google accepted it and one of the free models really answered. "" removes it. */
export async function saveGeminiKey(userId: string, input: { key?: string; noBilling: boolean; model?: string }): Promise<{ model: string | null; models: string[] }> {
  if (input.key === "") { await setSecretSetting(KEY, null); await setSetting(MODEL, { model: "", noBilling: false }); await audit({ actorUserId: userId, action: "gemini.key_removed" }); return { model: null, models: [] }; }
  const key = input.key?.trim() || (await getSecretSetting(KEY));
  if (!key) throw new AppError("Paste your Gemini API key first.", 400, "gemini_no_key");
  if (!input.noBilling) throw new AppError("Confirm that this key's Google project has no billing. Without that the app cannot be sure that Gemini costs nothing, and it does not use the key.", 422, "gemini_billing");
  const models = await geminiModels(key), wish = input.model ? [input.model] : models.slice(0, 5);
  if (!wish.length) throw new AppError("This key offers no Gemini Flash model.", 422, "gemini_no_model");
  let last: Error | null = null;
  for (const model of wish) {
    try { await geminiGenerate({ key, model }, { contents: [{ parts: [{ text: "Answer with the word ready." }] }] }, 30_000); await setSecretSetting(KEY, key); await setSetting(MODEL, { model, noBilling: true }); await audit({ actorUserId: userId, action: "gemini.key_saved", details: { model } }); return { model, models }; }
    catch (e) { last = e as Error; if (e instanceof AppError && e.code === "gemini_refused") break; }
  }
  throw last ?? new AppError("No Gemini model answered.", 502, "gemini_error");
}

export interface GeminiAnswer { text: string; inputTokens: number | null; outputTokens: number | null }
/** One request to generateContent. The key travels in a header, never in the address. */
export async function geminiGenerate(cfg: { key: string; model: string }, body: Record<string, unknown>, timeoutMs = 240_000): Promise<GeminiAnswer> {
  const r = await http<{ candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> }; finishReason?: string }>; promptFeedback?: { blockReason?: string }; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number } }>(`${GEMINI_API}/models/${encodeURIComponent(cfg.model)}:generateContent`, { method: "POST", headers: { "x-goog-api-key": cfg.key }, json: body, timeoutMs });
  if (r.status !== 200) throw geminiError(r.status, r.data);
  if (r.data.promptFeedback?.blockReason) throw new AppError(`Google refused to process this content (${r.data.promptFeedback.blockReason}).`, 422, "gemini_blocked");
  const c = r.data.candidates?.[0], text = (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("").trim(), u = r.data.usageMetadata;
  if (!text) throw new AppError(`Gemini gave no answer${c?.finishReason ? ` (${c.finishReason})` : ""}.`, 502, "gemini_empty");
  return { text, inputTokens: u?.promptTokenCount ?? null, outputTokens: u ? (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) : null };
}
