import { z } from "zod";
import { audit, getSecretSetting, listModels, setSecretSetting, type AiProvider } from "@sm/core";
import { apiUser, apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

const PROVIDERS = ["anthropic", "openrouter", "openai"] as const;
const BASE: Record<(typeof PROVIDERS)[number], string> = { anthropic: "https://api.anthropic.com/v1", openai: "https://api.openai.com/v1", openrouter: "https://openrouter.ai/api/v1" };

/** Which additional providers hold a key (for fallback and per-job models). A key is never sent back: only whether one is stored. */
export const GET = handle(async () => {
  await apiUser();
  return json({ providers: Object.fromEntries(await Promise.all(PROVIDERS.map(async (p) => [p, Boolean(await getSecretSetting(`ai.key.${p}`))]))) });
});

/** Stores or removes one provider's key. The key is checked with the provider first (it must list its models), then stored encrypted. Needs the password entered again recently. */
export const POST = handle(async (req) => {
  const user = await apiUserRecentAuth(), i = await parseJson(req, z.object({ provider: z.enum(PROVIDERS), apiKey: z.string().trim().max(500) }));
  if (i.apiKey) await listModels({ provider: i.provider as AiProvider, apiKey: i.apiKey, baseUrl: BASE[i.provider] });
  await setSecretSetting(`ai.key.${i.provider}`, i.apiKey || null);
  await audit({ actorUserId: user.id, action: i.apiKey ? "ai.key.set" : "ai.key.remove", details: { provider: i.provider } });
  return json({ ok: true, provider: i.provider, stored: Boolean(i.apiKey) });
});
