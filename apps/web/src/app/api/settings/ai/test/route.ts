import { complete, getAiConfig } from "@sm/core";
import { apiUser, handle, json, HttpError } from "@/lib/api";

/** One short request with the saved provider, key and model, to show that they work together. */
export const POST = handle(async () => {
  await apiUser();
  const cfg = await getAiConfig();
  if (!cfg) throw new HttpError(412, "Save an API key first.", "ai_not_configured");
  const started = Date.now();
  const text = await complete(cfg, { system: "Reply with one short sentence.", user: "Say that the connection works.", maxTokens: 40, temperature: 0, timeoutMs: 30_000 });
  return json({ ok: true, model: cfg.model, provider: cfg.provider, reply: text.slice(0, 300), ms: Date.now() - started });
});
