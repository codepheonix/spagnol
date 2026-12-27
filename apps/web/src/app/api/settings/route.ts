import { saveYoutubeKey } from "@sm/core";
import { z } from "zod";
import { cookies } from "next/headers";
import { prisma } from "@sm/db";
import { getSecretSetting, setSecretSetting, setSetting, getSetting, audit, hasRecentAuth, getAiConfig, detectProvider, resolveBaseUrl, listModels, type AiProvider } from "@sm/core";
import { ZernioClient } from "@sm/integrations";
import { apiSession, apiUser, handle, json, parseJson, HttpError } from "@/lib/api";
import { LOCALE_COOKIE } from "@/lib/auth";

const schema = z.object({ zernioApiKey: z.string().max(500).optional(), zernioWebhookSecret: z.string().max(500).optional(), aiApiKey: z.string().max(500).optional(), aiProvider: z.enum(["anthropic", "openrouter", "openai", "local", "custom"]).optional(), aiBaseUrl: z.string().max(300).optional(), aiModel: z.string().max(200).optional(), youtubeApiKey: z.string().max(200).optional(), locale: z.enum(["it", "en"]).optional(), timezone: z.string().max(64).optional() });

/** Secrets are write-only: the GET only says whether a value exists. */
export const GET = handle(async () => {
  const user = await apiUser();
  return json({
    zernioApiKey: Boolean((await getSecretSetting("zernio.apiKey")) ?? process.env.ZERNIO_API_KEY),
    zernioWebhookSecret: Boolean((await getSecretSetting("zernio.webhookSecret")) ?? process.env.ZERNIO_WEBHOOK_SECRET),
    aiApiKey: Boolean((await getSecretSetting("ai.apiKey")) ?? process.env.AI_API_KEY),
    aiProvider: (await getAiConfig())?.provider ?? null,
    aiModel: (await getAiConfig())?.model ?? "",
    locale: user.locale,
    timezone: user.timezone,
    storageDriver: process.env.STORAGE_DRIVER ?? "local",
    publicAppUrl: process.env.PUBLIC_APP_URL ?? null,
    nativeApps: { meta: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET), google: Boolean(process.env.GOOGLE_CLIENT_ID), linkedin: Boolean(process.env.LINKEDIN_CLIENT_ID), tiktok: Boolean(process.env.TIKTOK_CLIENT_KEY), x: Boolean(process.env.X_CLIENT_ID) },
  });
});

export const POST = handle(async (req) => {
  const { user, session } = await apiSession();
  const input = await parseJson(req, schema);
  // Keys and signing secrets: the password must have been entered in this session in the last ten minutes.
  if ((input.zernioApiKey !== undefined || input.zernioWebhookSecret !== undefined || input.aiApiKey !== undefined || input.aiBaseUrl !== undefined || input.aiProvider !== undefined || input.youtubeApiKey !== undefined) && !hasRecentAuth(session)) throw new HttpError(403, "Confirm your password to continue.", "reauth_required");
  const changed: string[] = [];
  if (input.zernioApiKey !== undefined) {
    if (input.zernioApiKey) {
      // Verify the key before saving (one cheap call).
      await new ZernioClient(input.zernioApiKey).listProfiles();
    }
    await setSecretSetting("zernio.apiKey", input.zernioApiKey || null);
    changed.push("zernio.apiKey");
  }
  if (input.zernioWebhookSecret !== undefined) {
    await setSecretSetting("zernio.webhookSecret", input.zernioWebhookSecret || null);
    changed.push("zernio.webhookSecret");
  }
  if (input.aiApiKey !== undefined || input.aiProvider !== undefined || input.aiBaseUrl !== undefined) {
    // A new key, provider or address is checked with the provider (it must list its models)
    // before anything is saved, so a wrong combination never replaces a working one.
    const current = await getAiConfig();
    const apiKey = input.aiApiKey || current?.apiKey || "";
    if (input.aiProvider === "local" && !input.aiApiKey) {
      await setSetting("ai.provider", "local"); // a saved online key stays, encrypted, for switching back
      await setSetting("ai.baseUrl", "");
      changed.push("ai.provider");
    } else if (input.aiApiKey === "") {
      await setSecretSetting("ai.apiKey", null);
      if (current?.provider === "local") await setSetting("ai.provider", "");
      changed.push("ai.apiKey");
    } else if (apiKey) {
      const provider: AiProvider = input.aiProvider ?? (input.aiApiKey ? detectProvider(input.aiApiKey) : current?.provider ?? detectProvider(apiKey));
      const baseUrl = await resolveBaseUrl(provider, input.aiBaseUrl ?? ((await getSetting<string>("ai.baseUrl")) || null));
      await listModels({ provider, apiKey, baseUrl });
      if (input.aiApiKey) await setSecretSetting("ai.apiKey", input.aiApiKey);
      await setSetting("ai.provider", provider);
      await setSetting("ai.baseUrl", provider === "custom" ? baseUrl : "");
      if (current && current.provider !== provider && input.aiModel === undefined) await setSetting("ai.model", "");
      changed.push("ai.apiKey", "ai.provider", "ai.baseUrl");
    }
  }
  if (input.aiModel !== undefined && !(input.aiApiKey === "")) {
    // The model the owner picked (an id listed by the provider, or typed by hand).
    await setSetting("ai.model", input.aiModel.trim());
    changed.push("ai.model");
  }
  if (input.youtubeApiKey !== undefined) {
    // Checked with one cheap call (1 quota unit) before it is saved.
    if (input.youtubeApiKey) {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=id&chart=mostPopular&maxResults=1&key=${encodeURIComponent(input.youtubeApiKey)}`, { redirect: "error", signal: AbortSignal.timeout(15_000) }).catch(() => null);
      if (!r || r.status !== 200) throw new HttpError(422, "YouTube refused this key. Check that the YouTube Data API v3 is enabled for it.", "youtube_key_refused");
    }
    await saveYoutubeKey(user.id, input.youtubeApiKey);
    changed.push("youtube.apiKey");
  }
  if (input.locale || input.timezone) {
    await prisma.user.update({ where: { id: user.id }, data: { locale: input.locale, timezone: input.timezone } });
    if (input.locale) (await cookies()).set(LOCALE_COOKIE, input.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    changed.push("user");
  }
  await audit({ actorUserId: user.id, action: "settings.update", details: { changed } });
  return json({ ok: true, changed });
});
