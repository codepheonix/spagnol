import { z } from "zod";
import { detectProvider, getAiConfig, listModels, resolveBaseUrl } from "@sm/core";
import { apiSession, handle, json, parseJson, HttpError } from "@/lib/api";
import { hasRecentAuth } from "@sm/core";

const schema = z.object({ apiKey: z.string().max(500).optional(), provider: z.enum(["anthropic", "openrouter", "openai", "local", "custom"]).optional(), baseUrl: z.string().max(300).optional() });

/**
 * The models a key can use, asked of the provider. With no key in the request it uses the saved
 * one. Trying a new key or address needs a recently confirmed password, like saving one.
 * The key is never returned.
 */
export const POST = handle(async (req) => {
  const { session } = await apiSession();
  const input = await parseJson(req, schema);
  if ((input.apiKey || input.baseUrl) && !hasRecentAuth(session)) throw new HttpError(403, "Confirm your password to continue.", "reauth_required");
  if (input.provider === "local") throw new HttpError(422, "The model runs on your computer, which this page cannot reach. Type its name.", "ai_local");
  const saved = await getAiConfig();
  const apiKey = input.apiKey || saved?.apiKey;
  if (!apiKey) throw new HttpError(422, "Enter an API key first.", "ai_key_missing");
  const provider = input.provider ?? (input.apiKey ? detectProvider(input.apiKey) : saved!.provider);
  const baseUrl = await resolveBaseUrl(provider, input.baseUrl || (provider === saved?.provider ? saved.baseUrl : null) || null);
  const models = (await listModels({ provider, apiKey, baseUrl })).sort((a, b) => a.id.localeCompare(b.id));
  return json({ provider, models }, { headers: { "cache-control": "no-store" } });
});
