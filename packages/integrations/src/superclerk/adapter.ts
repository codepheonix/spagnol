/**
 * Superclerk gateway adapter. The owner's Superclerk API key is gateway-level (stored encrypted
 * in iGerald's settings); each connected account only records its Superclerk social account id.
 *
 * Connecting: iGerald creates a Superclerk connect link (30 minutes, single account) whose
 * `externalReference` is iGerald's own sign-in state. The person signs in on the platform through
 * Superclerk's approved app — no developer app of their own, no Superclerk account. On return
 * iGerald reads the link from Superclerk (never trusting the redirect) and checks the reference.
 *
 * Publishing: iGerald's queue decides when; Superclerk is asked to publish now, with the target's
 * idempotency key, so a retry cannot create a second post.
 *
 * Not used here yet: Superclerk's Inbox (comments / messages) and its TikTok direct post (TikTok
 * stays in the manual folders). Their capabilities say so.
 */
import { SuperclerkClient, SUPERCLERK_BASE, type ScPost, type SuperclerkPlatform } from "./client";
import {
  type AccountContext,
  type CapabilityMap,
  type ConnectResult,
  type DateRange,
  type HealthResult,
  type MetricResult,
  type ProviderDescriptor,
  type ProviderId,
  type PublishResult,
  type PublishStatus,
  type SocialAdapter,
  type TargetPost,
  type ValidationIssue,
  type ValidationResult,
  ProviderError,
} from "../contract";

export const SUPERCLERK_PLATFORM_MAP: Partial<Record<ProviderId, SuperclerkPlatform>> = {
  instagram: "instagram",
  facebook: "facebook",
  linkedin: "linkedin",
  threads: "threads",
  tiktok: "tiktok",
  youtube: "youtube",
  x: "x",
  googlebusiness: "googlebusiness",
};

/** What this adapter does through Superclerk today (checked against Superclerk's OpenAPI, Dec 2026). */
const CAPS: Record<SuperclerkPlatform, CapabilityMap> = {
  instagram: { connect: "supported", publish_text: "unsupported", publish_image: "supported", publish_video: "supported", publish_carousel: "supported", publish_story: "supported", publish_short: "supported", read_analytics: "supported", read_comments: "unsupported", reply_comment: "unsupported", send_dm: "unsupported" },
  facebook: { connect: "supported", publish_text: "supported", publish_image: "supported", publish_video: "supported", publish_carousel: "supported", publish_story: "supported", publish_short: "supported", publish_link: "supported", read_analytics: "supported", read_comments: "unsupported", send_dm: "unsupported" },
  linkedin: { connect: "supported", publish_text: "supported", publish_image: "supported", publish_video: "supported", publish_carousel: "supported", publish_link: "supported", read_analytics: "supported", read_comments: "unsupported" },
  threads: { connect: "supported", publish_text: "supported", publish_image: "supported", publish_video: "supported", publish_carousel: "supported", read_analytics: "supported", read_comments: "unsupported" },
  tiktok: { connect: "supported", publish_video: "unsupported", publish_carousel: "unsupported", read_analytics: "supported", read_comments: "unsupported" },
  youtube: { connect: "supported", publish_video: "supported", publish_short: "supported", read_analytics: "supported", read_comments: "unsupported" },
  x: { connect: "supported", publish_text: "supported", publish_image: "supported", publish_video: "supported", publish_carousel: "supported", read_analytics: "supported", read_comments: "unsupported" },
  googlebusiness: { connect: "supported", publish_text: "supported", publish_image: "supported", publish_link: "supported", read_analytics: "supported", read_reviews: "unsupported" },
};

const NAMES: Record<SuperclerkPlatform, string> = { instagram: "Instagram", facebook: "Facebook Page", linkedin: "LinkedIn", threads: "Threads", tiktok: "TikTok", youtube: "YouTube", x: "X", googlebusiness: "Google Business Profile" };
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const VIDEO_TYPES = ["video/mp4"];
const MAX_IMAGE = 20 * 1024 * 1024;
const MAX_VIDEO = 5 * 1024 * 1024 * 1024 - 5 * 1024 * 1024;

/** Words Superclerk's app ids are matched against when the owner has not pinned one. */
const APP_HINTS: Record<SuperclerkPlatform, string[]> = {
  instagram: ["instagram"],
  facebook: ["facebook_pages", "facebook-pages", "facebookpages", "facebook"],
  linkedin: ["linkedin"],
  threads: ["threads"],
  tiktok: ["tiktok"],
  youtube: ["youtube"],
  x: ["twitter", "x"],
  googlebusiness: ["google_business", "googlebusiness", "google-business", "gbp"],
};

export async function resolveSuperclerkApp(client: SuperclerkClient, platform: SuperclerkPlatform): Promise<string> {
  const { apps } = await client.listApps();
  const ids = apps.filter((a) => a.connectable).map((a) => a.id);
  for (const hint of APP_HINTS[platform]) {
    const exact = ids.find((id) => id.toLowerCase() === hint);
    if (exact) return exact;
  }
  for (const hint of APP_HINTS[platform]) {
    if (hint.length < 3) continue;
    const partial = ids.find((id) => id.toLowerCase().includes(hint));
    if (partial) return partial;
  }
  throw new ProviderError(`Superclerk does not offer a ${NAMES[platform]} connection on this key (connectable apps: ${ids.join(", ") || "none"}).`, { category: "unsupported", retryable: false });
}

function gateway(ctx: AccountContext): SuperclerkClient {
  if (!ctx.gateway?.apiKey) throw new ProviderError("Superclerk API key is not configured (Settings → Superclerk).", { category: "auth_expired", retryable: false });
  return new SuperclerkClient(ctx.gateway.apiKey, ctx.gateway.baseUrl || SUPERCLERK_BASE);
}
function scAccountId(ctx: AccountContext): string {
  const id = ctx.gateway?.accountId ?? (ctx.metadata.superclerkAccountId as string | undefined);
  if (!id) throw new ProviderError("Missing Superclerk account id for this connection.", { category: "not_found", retryable: false });
  return id;
}

/** The options Superclerk requires for each platform, from the post and its overrides. */
export function platformSpecificData(platform: SuperclerkPlatform, t: TargetPost): Record<string, unknown> {
  const hasVideo = t.media.some((m) => VIDEO_TYPES.includes(m.mimeType));
  const o = t.overrides ?? {};
  switch (platform) {
    case "instagram":
      return { format: (o.format as string) ?? (hasVideo ? "reel" : "post") };
    case "facebook":
      return { format: (o.format as string) ?? (hasVideo ? "reel" : "post"), ...(t.link && !hasVideo ? { linkUrl: t.link } : {}) };
    case "linkedin":
      return { format: "post" };
    case "threads":
      return {};
    case "x":
      return o.aiGenerated === true ? { isAiGenerated: true } : {};
    case "youtube":
      return {
        title: String(t.title || t.body.split("\n")[0] || "Video").slice(0, 100),
        categoryId: String(o.categoryId ?? "22"),
        selfDeclaredMadeForKids: false,
        // The content brain's videos are AI-made: disclosed unless the owner says otherwise.
        containsSyntheticMedia: o.aiGenerated !== false,
        hasPaidProductPlacement: false,
        communityGuidelinesCertified: true,
        privacyStatus: (o.privacy as string) ?? "public",
        notifySubscribers: true,
      };
    case "googlebusiness":
      return { topicType: "STANDARD", languageCode: String(o.languageCode ?? "en"), ...(t.link ? { callToAction: { actionType: "LEARN_MORE", url: t.link } } : {}) };
    case "tiktok":
      throw new ProviderError("TikTok is posted by hand from the TikTok folders in this app.", { category: "unsupported", retryable: false });
  }
}

function postText(platform: SuperclerkPlatform, t: TargetPost): string {
  const linkInline = t.link && !["facebook", "googlebusiness"].includes(platform);
  return `${t.body}${linkInline && !t.body.includes(t.link!) ? `\n\n${t.link}` : ""}`.trim();
}

function toResult(post: ScPost, accountId: string): PublishResult {
  const p = post.platforms.find((x) => x.accountId === accountId) ?? post.platforms[0];
  if (p?.status === "failed") throw new ProviderError(`Superclerk: ${p.error ?? "publishing failed"}`, { category: "provider_error", retryable: false });
  if (p?.status === "published") return { status: "published", remotePostId: post.id, remoteUrl: p.url, raw: { platformPostId: p.remoteID } };
  return { status: "processing", remotePostId: post.id, remoteUrl: p?.url ?? null };
}

export function makeSuperclerkAdapter(provider: ProviderId): SocialAdapter {
  const platform = SUPERCLERK_PLATFORM_MAP[provider];
  if (!platform) throw new Error(`Superclerk does not support ${provider}.`);
  const descriptor: ProviderDescriptor = {
    id: provider,
    backend: "superclerk",
    displayName: `${NAMES[platform]} (via Superclerk)`,
    connect: { kind: "oauth", notes: "Sign-in through Superclerk's approved app: no developer app and no Superclerk account needed by the person connecting." },
    capabilities: CAPS[platform],
    limits: { maxTextLength: platform === "x" ? 280 : platform === "linkedin" ? 3000 : platform === "googlebusiness" ? 1500 : 2200, maxImageBytes: MAX_IMAGE, maxVideoBytes: MAX_VIDEO, imageMimeTypes: IMAGE_TYPES, videoMimeTypes: VIDEO_TYPES, maxImages: platform === "x" ? 4 : 35 },
    implementationStatus: "CODE_COMPLETE_NEEDS_CREDENTIALS",
    docsUrl: "https://docs.superclerk.com/social",
  };

  return {
    descriptor,

    async discoverCapabilities(): Promise<CapabilityMap> {
      return { ...CAPS[platform] };
    },

    async buildAuthorizationUrl(input) {
      const apiKey = input.extra?.apiKey;
      if (!apiKey) throw new ProviderError("Superclerk API key is not configured (Settings → Superclerk).", { category: "auth_expired", retryable: false });
      const c = new SuperclerkClient(apiKey, input.extra?.baseUrl || SUPERCLERK_BASE);
      const appID = input.extra?.appID || (await resolveSuperclerkApp(c, platform));
      const back = new URL(input.redirectUri);
      back.searchParams.set("state", input.state);
      const link = await c.createConnectLink({ appID, returnURL: back.toString(), externalReference: input.state }, `connect:${input.state}`);
      if (!link.url) throw new ProviderError("Superclerk did not return a connect link.", { category: "provider_error", retryable: true });
      // The link id travels back through the state row so the return can be checked server-side.
      input.extra!.__linkId = link.id;
      return link.url;
    },

    async exchangeAuthorizationCode(input): Promise<ConnectResult> {
      const apiKey = input.callbackParams.__apiKey;
      const linkId = input.callbackParams.__linkId;
      if (!apiKey || !linkId) throw new ProviderError("Superclerk connection details are missing — start the connection again.", { category: "auth_expired", retryable: false });
      const c = new SuperclerkClient(apiKey, input.callbackParams.__baseUrl || SUPERCLERK_BASE);
      // The redirect proves nothing; the link itself is read from Superclerk. A link still in
      // set-up gets a few seconds to finish.
      let link = await c.getConnectLink(linkId);
      for (let i = 0; i < 5 && link.status === "processing"; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        link = await c.getConnectLink(linkId);
      }
      if (link.externalReference !== input.state) throw new ProviderError("This connection does not belong to the sign-in that started it.", { category: "permission", retryable: false });
      if (link.status !== "succeeded" || !link.connection) throw new ProviderError(link.status === "expired" ? "The connect link expired after 30 minutes. Start again." : `The connection did not finish (${link.status}${link.error ? `: ${link.error}` : ""}).`, { category: "permission", retryable: false });
      const { accounts } = await c.listSocialAccounts();
      const mine = accounts.filter((a) => a.connectionID === link.connection!.id && a.platform === platform && a.status === "active");
      if (!mine.length) throw new ProviderError(`Signed in, but no ${NAMES[platform]} account was chosen on that connection.`, { category: "not_found", retryable: false });
      return {
        accounts: mine.map((a) => ({ externalAccountId: a.nativeId, displayName: a.label, accountType: platform === "facebook" ? "page" : "profile", metadata: { superclerkAccountId: a.id, superclerkConnectionId: link.connection!.id, gatewayAccountId: a.id, ...(platform === "tiktok" ? { tiktokUploadAuthorized: Boolean(a.tiktokUploadAuthorized) } : {}) } })),
        credentials: {}, // nothing per account: the gateway key stays in settings
        expiresAt: null,
      };
    },

    async verifyConnection(ctx): Promise<HealthResult> {
      try {
        const id = scAccountId(ctx);
        const { accounts } = await gateway(ctx).listSocialAccounts();
        const a = accounts.find((x) => x.id === id);
        if (!a) return { ok: false, status: "error", message: "Superclerk no longer has this account. Connect it again." };
        if (a.status !== "active") return { ok: false, status: "error", message: `Superclerk reports the account as ${a.status}. Connect it again.` };
        return { ok: true, status: "healthy", message: `Connected through Superclerk as ${a.label}.` };
      } catch (err) {
        return { ok: false, status: "error", message: (err as Error).message };
      }
    },

    async revoke(ctx) {
      await gateway(ctx).disconnectSocialAccount(scAccountId(ctx));
    },

    async validatePost(_ctx, t): Promise<ValidationResult> {
      const issues: ValidationIssue[] = [];
      const images = t.media.filter((m) => m.mimeType.startsWith("image/"));
      const videos = t.media.filter((m) => m.mimeType.startsWith("video/"));
      if (platform === "tiktok") issues.push({ level: "error", code: "manual_platform", message: "TikTok is posted by hand from the TikTok folders." });
      for (const m of t.media) {
        if (![...IMAGE_TYPES, ...VIDEO_TYPES].includes(m.mimeType)) issues.push({ level: "error", code: "media_type", message: `${m.filename}: only JPEG, PNG, WebP and MP4 can be sent.` });
        if (IMAGE_TYPES.includes(m.mimeType) && m.sizeBytes > MAX_IMAGE) issues.push({ level: "error", code: "image_too_big", message: `${m.filename}: images must be 20 MB or less.` });
      }
      if (platform === "instagram" && !t.media.length) issues.push({ level: "error", code: "media_required", message: "Instagram needs a photo or a video." });
      if (platform === "youtube" && videos.length !== 1) issues.push({ level: "error", code: "video_required", message: "YouTube needs exactly one MP4 video." });
      const text = postText(platform, t);
      if (descriptor.limits.maxTextLength && text.length > descriptor.limits.maxTextLength) issues.push({ level: "error", code: "too_long", message: `${NAMES[platform]} allows ${descriptor.limits.maxTextLength} characters; this has ${text.length}.` });
      if (!text && !t.media.length) issues.push({ level: "error", code: "empty", message: "The post is empty." });
      if (platform === "x" && images.length > 4) issues.push({ level: "error", code: "too_many_images", message: "X allows up to four photos." });
      return { ok: !issues.some((i) => i.level === "error"), issues, format: videos.length ? "video" : images.length > 1 ? "carousel" : images.length ? "image" : "text" };
    },

    async publish(ctx, t, idempotencyKey): Promise<PublishResult> {
      const c = gateway(ctx);
      const accountId = scAccountId(ctx);
      const psd = platformSpecificData(platform, t);
      const mediaItems: Array<{ assetId: string; altText?: string }> = [];
      for (const [i, m] of t.media.entries()) {
        const assetId = await c.uploadMedia({ filename: m.filename, contentType: m.mimeType, bytes: await m.read() }, `${idempotencyKey}:media:${i}`);
        mediaItems.push({ assetId, ...(m.altText ? { altText: m.altText.slice(0, 1000) } : {}) });
      }
      const post = await c.createPost({ content: postText(platform, t), mediaItems, platforms: [{ accountId, platform, platformSpecificData: psd }], publishNow: true }, idempotencyKey);
      return toResult(post, accountId);
    },

    async getPublishStatus(ctx, remotePostId): Promise<PublishStatus> {
      try {
        const post = await gateway(ctx).getPost(remotePostId);
        const p = post.platforms.find((x) => x.accountId === scAccountId(ctx)) ?? post.platforms[0];
        switch (p?.status) {
          case "published":
            return { status: "published", remoteUrl: p.url };
          case "failed":
            return { status: "failed", error: p.error ?? "Superclerk reported a failure.", errorCategory: "provider_error" };
          case "cancelled":
            return { status: "deleted" };
          case "outcome_unknown":
            return { status: "unknown", error: "Superclerk could not confirm whether the platform accepted the post." };
          default:
            return { status: "processing", remoteUrl: p?.url ?? null };
        }
      } catch (err) {
        return { status: "unknown", error: (err as Error).message };
      }
    },

    /** After an interrupted attempt: a post with the same text for this account since `since` means it already went out. */
    async findRecentPost(ctx, t, since) {
      const r = await gateway(ctx).listPosts();
      const posts = r.posts ?? r.data ?? [];
      const accountId = scAccountId(ctx);
      const text = postText(platform, t);
      const hit = posts.find((p) => p.createdAt >= since.getTime() - 60_000 && p.content === text && p.platforms.some((x) => x.accountId === accountId && x.status !== "failed" && x.status !== "cancelled"));
      if (!hit) return null;
      return { remotePostId: hit.id, remoteUrl: hit.platforms.find((x) => x.accountId === accountId)?.url ?? null };
    },

    async fetchMetrics(ctx, _range: DateRange): Promise<MetricResult[]> {
      const c = gateway(ctx);
      const id = scAccountId(ctx);
      const now = new Date();
      const out: MetricResult[] = [];
      const acc = await c.accountAnalytics(id);
      for (const g of acc.groups ?? []) for (const m of g.metrics) out.push({ scope: "account", subjectId: ctx.externalAccountId, metric: m.key, granularity: "lifetime", bucketTime: now, value: m.value, source: "superclerk:/v1/social/accounts/{id}/analytics" });
      const posts = await c.postAnalytics(id);
      for (const p of posts.posts ?? []) for (const m of p.metrics) out.push({ scope: "post", subjectId: p.id, metric: m.key, granularity: "lifetime", bucketTime: now, value: m.value, source: "superclerk:/v1/social/accounts/{id}/analytics/posts" });
      return out;
    },
  };
}
