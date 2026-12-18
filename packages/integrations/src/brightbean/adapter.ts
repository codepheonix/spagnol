/**
 * SocialAdapter over BrightBean Platform. One adapter per network; the BrightBean channel id is
 * `ctx.gateway.accountId`, the bearer (OAuth access token or workspace API key) is `ctx.gateway.apiKey`.
 *
 * Publishing: iGerald's queue stays the only scheduling authority. When a target is due, this
 * adapter creates a BrightBean draft and asks for "publish now" — both with idempotency keys
 * derived from our PublishAttempt key, so a retry within 24 h never posts twice. If the
 * connection lacks publish rights, or the BrightBean workspace requires approval, BrightBean puts
 * the post in its Review: we report it as processing (never as published or scheduled) and
 * reconciliation keeps reading its real state.
 */
import type { AccountContext, CapabilityMap, MetricResult, ProviderDescriptor, ProviderId, PublishResult, PublishStatus, SocialAdapter, TargetPost, ValidationIssue, ValidationResult } from "../contract";
import { ProviderError } from "../contract";
import { BrightBeanMcp, type BrightBeanChannel, type BrightBeanPost, type BrightBeanWrite } from "./client";

/** BrightBean platform name → iGerald provider id. Mastodon and DEV have no iGerald card yet. */
export const BRIGHTBEAN_PLATFORM_MAP: Record<string, ProviderId> = {
  facebook: "facebook",
  instagram: "instagram",
  threads: "threads",
  linkedin: "linkedin",
  tiktok: "tiktok",
  youtube: "youtube",
  pinterest: "pinterest",
  bluesky: "bluesky",
  google_business: "googlebusiness",
};

interface Spec {
  charLimit: number;
  media: "video" | "visual" | null;
  maxImages: number;
  maxVideoBytes: number;
  caps: CapabilityMap;
}

const NO_ENGAGEMENT: CapabilityMap = { read_comments: "unsupported", reply_comment: "unsupported", read_dm: "unsupported", send_dm: "unsupported", delete_post: "unsupported", edit_post: "unsupported", schedule_remote: "unsupported" };
const GIB = 1024 ** 3;
const MIB = 1024 ** 2;

/** Defaults from brightbean-platform-agent/reference/platforms.md; the channel's own `capabilities` win. */
const SPECS: Partial<Record<ProviderId, Spec>> = {
  facebook: { charLimit: 63206, media: null, maxImages: 10, maxVideoBytes: 3 * GIB, caps: { publish_text: "supported", publish_image: "supported", publish_video: "supported", publish_carousel: "supported", publish_story: "supported", first_comment: "supported" } },
  instagram: { charLimit: 2200, media: "visual", maxImages: 10, maxVideoBytes: GIB, caps: { publish_text: "unsupported", publish_image: "supported", publish_video: "supported", publish_carousel: "supported", publish_story: "supported", first_comment: "supported" } },
  threads: { charLimit: 500, media: null, maxImages: 20, maxVideoBytes: GIB, caps: { publish_text: "supported", publish_image: "supported", publish_video: "supported", publish_carousel: "supported", first_comment: "supported" } },
  linkedin: { charLimit: 3000, media: null, maxImages: 20, maxVideoBytes: 500 * MIB, caps: { publish_text: "supported", publish_image: "supported", publish_video: "supported", publish_carousel: "supported", first_comment: "supported" } },
  // Live service (18 Dec 2026): one video, or a photo carousel of up to 35 images (the docs' table still says video only).
  tiktok: { charLimit: 2200, media: "visual", maxImages: 35, maxVideoBytes: 3 * GIB, caps: { publish_text: "unsupported", publish_image: "supported", publish_carousel: "supported", publish_video: "supported" } },
  youtube: { charLimit: 5000, media: "video", maxImages: 0, maxVideoBytes: 3 * GIB, caps: { publish_text: "unsupported", publish_image: "unsupported", publish_video: "supported", publish_short: "supported" } },
  pinterest: { charLimit: 800, media: "visual", maxImages: 1, maxVideoBytes: 2 * GIB, caps: { publish_text: "unsupported", publish_image: "supported", publish_video: "supported", publish_link: "supported" } },
  bluesky: { charLimit: 300, media: null, maxImages: 4, maxVideoBytes: 50 * MIB, caps: { publish_text: "supported", publish_image: "supported", publish_video: "supported", first_comment: "supported" } },
  googlebusiness: { charLimit: 1500, media: null, maxImages: 10, maxVideoBytes: 0, caps: { publish_text: "supported", publish_image: "supported", publish_video: "unsupported" } },
};

/** Analytics BrightBean does not report for these networks. */
const NO_ANALYTICS = new Set<ProviderId>(["bluesky"]);

export function brightBeanSupports(provider: ProviderId): boolean {
  return Boolean(SPECS[provider]);
}

function descriptorFor(provider: ProviderId): ProviderDescriptor {
  const s = SPECS[provider]!;
  return {
    id: provider,
    backend: "brightbean",
    displayName: `${provider} via BrightBean`,
    connect: { kind: "gateway", notes: "Connected in BrightBean with its approved apps; iGerald imports the channel after you sign in to BrightBean." },
    capabilities: { connect: "supported", ...s.caps, ...NO_ENGAGEMENT, read_analytics: NO_ANALYTICS.has(provider) ? "unsupported" : "supported" },
    limits: { maxTextLength: s.charLimit, maxImages: s.maxImages, maxVideoBytes: s.maxVideoBytes, maxImageBytes: 64 * MIB, imageMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"], videoMimeTypes: ["video/mp4", "video/quicktime", "video/webm"] },
    implementationStatus: "CODE_COMPLETE_NEEDS_CREDENTIALS",
    docsUrl: "https://github.com/brightbeanxyz/brightbean-platform-agent",
  };
}

function client(ctx: AccountContext): BrightBeanMcp {
  if (!ctx.gateway?.apiKey) throw new ProviderError("BrightBean is not connected for this workspace. Connect it in Settings → Integrations.", { category: "auth_expired", retryable: false });
  return new BrightBeanMcp(ctx.gateway.apiKey, ctx.gateway.baseUrl || undefined);
}

function channelId(ctx: AccountContext): string {
  const id = ctx.gateway?.accountId ?? ctx.externalAccountId;
  if (!id) throw new ProviderError("This account has no BrightBean channel id. Synchronize BrightBean again.", { category: "validation", retryable: false });
  return id;
}

function options(provider: ProviderId, t: TargetPost): Record<string, unknown> | undefined {
  const o = t.overrides as Record<string, any>;
  const hasVideo = t.media.some((m) => m.mimeType.startsWith("video/"));
  switch (provider) {
    case "tiktok":
      return { tiktok: { privacyLevel: o.tiktok?.privacyLevel ?? o.privacyLevel, aiGenerated: o.aiGenerated ?? true, ...(o.tiktok ?? {}) } };
    case "youtube":
      return { youtube: { privacyStatus: o.youtube?.privacyStatus ?? "public", containsSyntheticMedia: o.aiGenerated ?? true, madeForKids: false, ...(o.youtube ?? {}) } };
    case "instagram":
      return { instagram: { aiGenerated: o.aiGenerated ?? true, ...(o.instagram ?? {}) } };
    case "facebook":
      return hasVideo ? { facebook: { publishAs: o.facebook?.publishAs ?? "reel" } } : undefined;
    default:
      return undefined;
  }
}

function postArgs(provider: ProviderId, ctx: AccountContext, t: TargetPost, mediaAssetIds: string[]): Record<string, unknown> {
  const id = channelId(ctx);
  const o = t.overrides as Record<string, any>;
  const per: Record<string, unknown> = {};
  const opts = options(provider, t);
  if (opts) per.options = opts;
  if (provider === "pinterest" && o.boardId) per.boardId = String(o.boardId);
  let caption = t.body;
  if (t.link && provider !== "pinterest" && !caption.includes(t.link)) caption = `${caption}\n\n${t.link}`;
  return {
    accounts: [id],
    caption,
    ...(t.title ? { title: t.title } : {}),
    ...(o.firstComment && SPECS[provider]?.caps.first_comment === "supported" ? { firstComment: String(o.firstComment) } : {}),
    ...(provider === "pinterest" && t.link ? { linkUrl: t.link } : {}),
    ...(mediaAssetIds.length ? { mediaAssetIds } : {}),
    ...(Object.keys(per).length ? { perAccount: { [id]: per } } : {}),
  };
}

function ours(post: BrightBeanPost, accountId: string) {
  return post.channels?.find((c) => c.accountId === accountId) ?? post.channels?.[0] ?? null;
}

function statusOf(post: BrightBeanPost, accountId: string): PublishStatus {
  const ch = ours(post, accountId);
  if (ch?.status === "published") return { status: "published", remoteUrl: ch.url };
  if (ch?.status === "failed") return { status: "failed", error: ch.error ?? "BrightBean reported a failure", errorCategory: "provider_error" };
  if (post.status === "rejected") return { status: "failed", error: "Rejected in BrightBean Review", errorCategory: "rejected" };
  return { status: "processing", remoteUrl: ch?.url ?? null };
}

export function makeBrightBeanAdapter(provider: ProviderId): SocialAdapter {
  if (!SPECS[provider]) throw new Error(`BrightBean does not publish to ${provider}.`);
  const descriptor = descriptorFor(provider);
  const spec = SPECS[provider]!;

  return {
    descriptor,

    async discoverCapabilities(ctx) {
      const ch = (await client(ctx).listAccounts()).find((a) => a.id === channelId(ctx));
      if (!ch) return { connect: "needs_credentials" };
      return { ...descriptor.capabilities, first_comment: ch.capabilities.firstComment ? "supported" : "unsupported" };
    },

    async verifyConnection(ctx) {
      const list = await client(ctx).listAccounts();
      const ch: BrightBeanChannel | undefined = list.find((a) => a.id === channelId(ctx));
      if (!ch) return { ok: false, status: "error", message: "This channel is no longer shared with iGerald in BrightBean. Reconnect BrightBean and tick it." };
      if (ch.needsReconnect) return { ok: false, status: "error", message: `Reconnect ${ch.handle ?? provider} in BrightBean (Workspace settings → Social Accounts).` };
      if (ch.status === "token_expiring") return { ok: true, status: "warning", message: "BrightBean says this channel's sign-in expires soon. Reconnect it in BrightBean." };
      return { ok: true, status: "healthy", details: { handle: ch.handle, platform: ch.platform } };
    },

    async validatePost(ctx, t): Promise<ValidationResult> {
      const issues: ValidationIssue[] = [];
      // The channel itself is the authority: limits imported from BrightBean win over the defaults.
      const live = ((ctx.metadata as Record<string, any>)?.brightbean?.capabilities ?? {}) as BrightBeanChannel["capabilities"];
      const charLimit = typeof live.charLimit === "number" ? live.charLimit : spec.charLimit;
      const mediaRequired = live.mediaRequired !== undefined ? live.mediaRequired : spec.media;
      const images = t.media.filter((m) => m.mimeType.startsWith("image/"));
      const videos = t.media.filter((m) => m.mimeType.startsWith("video/"));
      const caption = t.link && provider !== "pinterest" && !t.body.includes(t.link) ? `${t.body}\n\n${t.link}` : t.body;
      if (caption.length > charLimit) issues.push({ level: "error", code: "too_long", message: `${provider} takes at most ${charLimit} characters (this is ${caption.length}).` });
      if (mediaRequired === "video" && videos.length !== 1) issues.push({ level: "error", code: "video_required", message: `${provider} needs exactly one video.` });
      if (mediaRequired === "visual" && t.media.length === 0) issues.push({ level: "error", code: "media_required", message: `${provider} needs an image or a video.` });
      if (provider === "tiktok" && videos.length && images.length) issues.push({ level: "error", code: "tiktok_mix", message: "A TikTok post is one video or a set of photos, not both." });
      if (images.length > spec.maxImages) issues.push({ level: "error", code: "too_many_images", message: `${provider} takes at most ${spec.maxImages} images.` });
      if (videos.length > 1) issues.push({ level: "error", code: "too_many_videos", message: "One video per post." });
      for (const v of videos) if (spec.maxVideoBytes && v.sizeBytes > spec.maxVideoBytes) issues.push({ level: "error", code: "video_too_large", message: `The video is larger than ${provider} accepts.` });
      if (provider === "googlebusiness" && videos.length) issues.push({ level: "error", code: "no_video", message: "Google Business posts take images only." });
      if (provider === "tiktok") {
        const o = t.overrides as Record<string, any>;
        if (!(o.tiktok?.privacyLevel ?? o.privacyLevel)) issues.push({ level: "error", code: "tiktok_privacy", message: "Choose who can see the TikTok video (TikTok requires it for every post)." });
      }
      if (provider === "youtube" && !t.title) issues.push({ level: "error", code: "title_required", message: "YouTube needs a title." });
      if (provider === "pinterest" && !(t.overrides as Record<string, any>).boardId) issues.push({ level: "error", code: "board_required", message: "Pick a Pinterest board." });
      const format = videos.length ? "video" : images.length > 1 ? "carousel" : images.length ? "image" : "text";
      return { ok: !issues.some((i) => i.level === "error"), issues, format };
    },

    async publish(ctx, t, idempotencyKey): Promise<PublishResult> {
      const bb = client(ctx);
      const id = channelId(ctx);
      if (provider === "tiktok") {
        const info = await bb.tool<{ canPost?: boolean; reason?: string; privacyLevelOptions?: string[] }>("social_get_tiktok_creator_info", { accountId: id });
        if (info.canPost === false) throw new ProviderError(`TikTok will not take a post right now: ${info.reason ?? "the creator cannot post"}`, { category: "validation", retryable: false });
        const level = (t.overrides as Record<string, any>).tiktok?.privacyLevel ?? (t.overrides as Record<string, any>).privacyLevel;
        if (info.privacyLevelOptions && !info.privacyLevelOptions.includes(level)) throw new ProviderError(`TikTok does not offer "${level}" for this account. Options: ${info.privacyLevelOptions.join(", ")}.`, { category: "validation", retryable: false });
      }
      const mediaAssetIds: string[] = [];
      for (const [i, m] of t.media.entries()) {
        mediaAssetIds.push(
          await bb.uploadMedia({ bytes: await m.read(), mimeType: m.mimeType, altText: m.altText, idempotencyKey: `${idempotencyKey}:m${i}`, width: m.width, height: m.height, durationSec: m.durationMs ? m.durationMs / 1000 : null }),
        );
      }
      const draft = await bb.tool<BrightBeanWrite>("social_create_draft", { ...postArgs(provider, ctx, t, mediaAssetIds), idempotencyKey: `${idempotencyKey}:c` });
      const postId = draft.post.id;
      const sent = await bb.tool<BrightBeanWrite>("social_publish_now", { postId, idempotencyKey: `${idempotencyKey}:p` });
      if (sent.routed === "pending_approval") return { status: "processing", remotePostId: postId, raw: { routed: "pending_approval", note: "Waiting in BrightBean Review" } };
      const s = statusOf(sent.post, id);
      if (s.status === "failed") throw new ProviderError(s.error ?? "BrightBean could not publish", { category: "provider_error", retryable: false, providerCode: "channel_failed" });
      if (s.status === "published") return { status: "published", remotePostId: postId, remoteUrl: s.remoteUrl ?? null, raw: { routed: sent.routed } };
      return { status: "processing", remotePostId: postId, remoteUrl: s.remoteUrl ?? null, raw: { routed: sent.routed } };
    },

    async getPublishStatus(ctx, remotePostId) {
      const r = await client(ctx).tool<{ post?: BrightBeanPost } & BrightBeanPost>("social_get_post", { postId: remotePostId });
      return statusOf(r.post ?? r, channelId(ctx));
    },

    async findRecentPost(ctx, t, since) {
      const r = await client(ctx).tool<{ data?: BrightBeanPost[] & { caption?: string }[] }>("social_list_posts", { accountId: channelId(ctx), updatedSince: since.toISOString(), limit: 50 });
      const posts = (r.data ?? []) as (BrightBeanPost & { caption?: string })[];
      const head = t.body.slice(0, 120);
      const hit = posts.find((p) => (p.caption ?? "").startsWith(head) && p.status !== "draft");
      if (!hit) return null;
      return { remotePostId: hit.id, remoteUrl: ours(hit, channelId(ctx))?.url ?? null };
    },

    async fetchMetrics(ctx): Promise<MetricResult[]> {
      if (NO_ANALYTICS.has(provider)) return [];
      const r = await client(ctx).tool<{ data?: { capturedAt: string; windowDays: number; metrics: Record<string, number> }[] }>("social_get_analytics", { accountId: channelId(ctx) });
      const snap = r.data?.[0];
      if (!snap) return [];
      const at = new Date(snap.capturedAt);
      // Only keys BrightBean returned; a missing key means the network does not report it (never 0).
      return Object.entries(snap.metrics).map(([metric, value]) => ({ scope: "account" as const, subjectId: ctx.accountId, metric, granularity: "month" as const, bucketTime: at, value: typeof value === "number" ? value : null, source: "brightbean", providerUpdatedAt: at }));
    },
  };
}

export function brightBeanDescriptors(): ProviderDescriptor[] {
  return (Object.keys(SPECS) as ProviderId[]).map(descriptorFor);
}
