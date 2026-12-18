import { z } from "zod";
import { complete, getAiConfig } from "@sm/core";
import { apiUser, handle, json, parseJson, HttpError } from "@/lib/api";

const schema = z.object({ model: z.string().trim().max(200).optional() });

/**
 * One short request with the saved provider and key, to show that they work together. The model
 * picked on the screen is tried even before it is saved; without one, the saved model is used.
 */
export const POST = handle(async (req) => {
  await apiUser();
  const cfg = await getAiConfig();
  if (!cfg) throw new HttpError(412, "Save an API key first.", "ai_not_configured");
  const { model } = await parseJson(req, schema).catch(() => ({ model: undefined }));
  const use = { ...cfg, model: model || cfg.model };
  if (!use.model) throw new HttpError(412, "Pick a model first (Show available models), then Test.", "ai_model_missing");
  const started = Date.now();
  const text = await complete(use, { system: "Reply with one short sentence.", user: "Say that the connection works.", maxTokens: 40, temperature: 0, timeoutMs: 30_000 });
  return json({ ok: true, model: use.model, provider: use.provider, reply: text.slice(0, 300), ms: Date.now() - started });
});
