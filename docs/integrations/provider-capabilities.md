# Provider capabilities and implementation status

Research reference: 4 Nov 2026 (Zernio OpenAPI v1.457.0, official provider docs). Verify again when credentials arrive.
Statuses: `LIVE_VERIFIED` (remote evidence in `docs/test-evidence/`), `CODE_COMPLETE_NEEDS_CREDENTIALS`, `AWAITING_PLATFORM_APPROVAL`, `UNSUPPORTED_BY_PROVIDER`, `REGION_OR_ACCOUNT_RESTRICTED`, `NOT_IMPLEMENTED`, `FAILED`.

## Native adapters (official APIs, `packages/integrations/src/<provider>`)

| Provider | Auth | Publish | Inbox | Analytics | Ads | Status | Notes |
|---|---|---|---|---|---|---|---|
| Telegram | Bot token (BotFather) + channel admin | text, photo, video, GIF, document, media group ≤10, delete, edit | ❌ Bot API has no channel comment/DM read for our use | ❌ no view counts via Bot API | ❌ | CODE_COMPLETE_NEEDS_CREDENTIALS | caption ≤1024, text ≤4096, photo ≤10 MB, video ≤50 MB (bot upload) |
| Bluesky | App password (AT Protocol) | text ≤300 graphemes, ≤4 images ≤1 MB, 1 video, delete | replies read + reply | likes/reposts/replies/quotes, followers | ❌ | CODE_COMPLETE_NEEDS_CREDENTIALS | DMs not tested |
| Discord | Bot token + channel id | text ≤2000, ≤10 attachments ≤10 MB, delete | ❌ | ❌ | ❌ | CODE_COMPLETE_NEEDS_CREDENTIALS | permalink needs guild id |
| Slack | Bot token (xoxb) + channel id | text, files (external upload flow), delete | ❌ | ❌ | ❌ | CODE_COMPLETE_NEEDS_CREDENTIALS | scopes chat:write, files:write, channels:read |
| Facebook Page | Facebook Login → owner picks the Page(s) for the brand → Page tokens (encrypted) | text/link, photo, multi-photo, video, first comment, delete. Scheduling is done by this app's queue only (Facebook's `scheduled_publish_time` is not used) | comments read/reply need `pages_read_user_content` / `pages_manage_engagement` (optional, off by default); DMs need `pages_messaging` approval | page followers, reach/engagements/views, per-post metrics — need `read_insights` (optional) | ❌ (Marketing API adapter not built) | CODE_COMPLETE_NEEDS_CREDENTIALS — verified only against a stand-in Graph server (`packages/core/src/meta-flow.test.ts`) | Graph API pinned to v25.0. Standard Access suffices for Pages the app admin manages; Advanced Access (App Review + Business Verification) for clients. After an uncertain send the worker looks the post up (`/{page}/posts`, caption + time) before re-sending |
| Instagram professional | (a) Facebook Login → account linked to a Page, Page token; (b) Instagram Login (`graph.instagram.com`, 60-day token refreshed automatically) — needs a second Meta app | image, carousel ≤10, reel, story, first comment; **media is fetched by URL → storage must sign URLs (supabase-edge / S3 / vercel-blob; not local disk)** | comments read/reply need `instagram_manage_comments` (optional); **Comment → DM private reply** (`POST /{ig-id}/messages`, recipient.comment_id, one per comment, 7 days) — stand-in verified, see `docs/meta-comment-dm.md`; DMs need approval | followers, posts, reach/profile_views, per-media likes/comments/reach/saves/shares/views — need `instagram_manage_insights` (optional) | ❌ | CODE_COMPLETE_NEEDS_CREDENTIALS — route (a) verified against a stand-in Graph server only; route (b) written from Meta's docs, not exercised at all | **JPEG only**, ≤8 MB images; no delete via API; publication is proven only by the media id from `media_publish` (a container id is not proof); uncertain sends are looked up in `/{ig}/media` before re-sending |
| Threads, YouTube, LinkedIn, Pinterest, Reddit, TikTok, X, Google Business, WhatsApp, Snapchat | — | — | — | — | — | NOT_IMPLEMENTED natively (Reddit/TikTok/GBP/Snapchat would also be AWAITING_PLATFORM_APPROVAL) | use the Zernio backend |

## Zernio gateway (`packages/integrations/src/zernio`, optional, replaceable)

Uses your Zernio API key (stored encrypted from Settings). Connect = Zernio-hosted OAuth (`GET /v1/connect/{platform}`), one Zernio profile per brand (`externalId = brandId`). Publish = `POST /v1/posts` with `Idempotency-Key` (24 h dedupe), media via `POST /v1/media/presign`. Analytics = `GET /v1/analytics` + `/v1/accounts/follower-stats` (follower stats need Zernio's analytics add-on; absent → metric omitted, never 0). Inbox = `/v1/inbox/comments`, `/v1/inbox/conversations`. Ads = `/v1/ads/campaigns`, `PUT /v1/ads/campaigns/{id}/status`. Webhooks = `X-Zernio-Event-Id` dedupe, `X-Zernio-Signature` HMAC-SHA256.

| Platform (Zernio) | Publish | Inbox | Analytics | Ads | Restrictions documented by Zernio |
|---|---|---|---|---|---|
| Facebook Page | post, photo, carousel, video, reel, story, schedule, first comment | comments, DMs | yes | Meta Ads (read, pause; create disabled here) | Ads need Business account, ad account, Page, payment method |
| Instagram | image, carousel ≤10, reel ≤15 min/300 MB, story, schedule | comments, DMs | yes | via Meta Ads | connect with **Facebook Login** to run ads (Instagram Login = posting only) |
| Threads | text, image, video, carousel | comments | yes | — | no DMs |
| YouTube | video, short, schedule, first comment | comments | yes | — | no DMs |
| LinkedIn | text, image, video, carousel, document, first comment | comments | yes | LinkedIn Ads | personal post analytics only for Zernio-published posts |
| TikTok | video, photo carousel | comments | yes | TikTok Ads | business messaging region-restricted (EEA incl. Italy) → `blocked_by_region` |
| Pinterest | pin image/video, board required | ❌ no inbox API | yes | Pinterest Ads | — |
| X | text, images, video, thread | comments, DMs (legacy only) | yes | X Ads | encrypted X Chat not readable |
| Bluesky | text, images, video | replies, DMs | yes | — | — |
| Google Business | post, image, link, event/offer | reviews + reply | yes | — | needs verified location |
| Telegram | text, image, video, document | DMs | — | — | — |
| Discord / Slack | messages + files | — | — | — | — |
| Reddit | — | — | — | — | temporarily unavailable on Zernio → `needs_approval` |
| Snapchat | — | — | — | — | closed beta → 403 `PLATFORM_BETA_RESTRICTED` |
| WhatsApp | messaging only | DMs, templates | — | CTWA ads | optional; the company does not use WhatsApp |

Zernio pricing (Build plan): 2 accounts free; 3–10 accounts $6/mo each; ads $0.01 per active ad/month after 500 free; messaging first 10,000 sent/month free.

## BrightBean Platform (`packages/integrations/src/brightbean`, preferred provider, replaceable)

Added 18 Dec 2026 on branch `brightbean-integration`. Hosted BrightBean Platform (platform.brightbean.xyz),
not the self-hosted Studio API and not the Intelligence API. One connection per iGerald workspace, stored
encrypted in `BrightBeanConnection`.

- **Connect with BrightBean** (primary): OAuth discovery → dynamic client registration (public client,
  exact https callback `/api/brightbean/callback`) → authorization code + PKCE S256 → MCP with the access
  token. Access 1 h; refresh 30 days, rotating — refreshes are serialized with a row lock. The single-use
  state binds the workspace and the signed-in user. OAuth tokens do not work on BrightBean's REST API, so
  every call goes through MCP.
- **API key** (alternative): a `bb_live_…` workspace key, recent sign-in required, checked before saving.
- **Channels**: imported with `social_list_accounts`; connecting a new network happens in BrightBean (its
  API has no connect endpoint), then Synchronize. Channels no longer shared are marked disconnected, never deleted.
- **Publishing**: iGerald's queue stays the scheduling authority. When due: media upload in parts straight to
  BrightBean storage → `social_create_draft` → `social_publish_now`, idempotency keys derived from our
  PublishAttempt key. A post sent to BrightBean Review (`pending_approval`) is reported as processing, never
  as published. Lost results are found again with `social_list_posts`.
- **Not used**: charged tools (`social_generate_images`, reference drafting) are refused in code.

| Network (BrightBean) | Publish | Analytics | Comments / DMs | Status |
|---|---|---|---|---|
| Instagram | image, video/reel, carousel, story | yes (live: followers, reach, impressions) | ❌ not in the API | Account listing and analytics LIVE (read-only); publishing MOCK TESTED |
| Facebook | text, image, video/reel, story | yes | ❌ | MOCK TESTED; BrightBean's own Meta app confirmed; no Facebook channel connected yet |
| LinkedIn (profile; pages as `linkedin` too) | text, image, video | profile: no aggregate analytics | ❌ | Account listing LIVE (read-only); publishing MOCK TESTED |
| TikTok | one video or up to 35 photos, privacy level required | yes | ❌ | Account listing and creator info LIVE (read-only); publishing MOCK TESTED |
| YouTube, Threads, Pinterest, Bluesky, Google Business | per platforms.md | yes (Bluesky no) | ❌ | MOCK TESTED |

Limits (BrightBean): 120 writes/min, 300 reads/min per credential; daily caps per channel (Instagram 25,
TikTok 15, LinkedIn 100, Facebook 200, YouTube 50). Uploads ≤ 64 MiB images, ≤ 3 GiB video.
Known gap: the publish job reads the whole media file into memory before the part upload — fine for short
videos; very large files need a worker with more memory. Comment-to-DM stays on the native Meta route;
BrightBean's inbox tools need its Chat product (free: 25 contacts/month, 2 channels, 4 automations).
Tests: `brightbean.test.ts` in integrations (16) and core (7) — stand-in server. Live read-only evidence: `docs/test-evidence/2026-12-18-brightbean-live-read-only.md`.

## Video for ideas — OpenRouter video API (`packages/core/src/video.ts`, optional)

Status: **IMPLEMENTED, stand-in tested — not LIVE_VERIFIED** (no real OpenRouter video has been made yet).

| Step | How | Notes |
|---|---|---|
| Key | `video.openrouterKey` (encrypted SystemSetting), checked with `GET /api/v1/key` before saving | Separate from the AI-drafts key; saving needs a recent password |
| Models and prices | `GET /api/v1/videos/models`, `pricing_skus.duration_seconds_with_audio / _without_audio` (USD per second) | Cached 10 min; upscale/edit-only models hidden; models without 9:16 refused |
| Plan | One clip per scene (max 8), closest supported duration, 9:16, 720p by default | Estimate = seconds × listed price |
| Start | `POST /api/brain/ideas/:id/video` with `confirmedUsd` | Server recomputes the price and refuses a different one; recent password required |
| Generate | `POST /api/v1/videos` per clip, poll `polling_url` every ~30 s (max ~40 min) | A clip interrupted between sending and saving is marked `uncertain`, never re-sent |
| Download | `unsigned_urls[0]` with the key; a redirect is followed without the key | ≤ 200 MB per clip; each clip kept in the Media library with `usage.cost` |
| Join | FFmpeg (`ffmpeg-static`, only in the `/api/jobs/tick` bundle): normalise to 720×1280/30 fps/AAC, then concat copy | Silent clips get silence; failed scenes are left out and reported |
| Attach | `ContentIdea.mediaId`; also added to that idea's draft/validated/scheduled posts that have no media | Nothing is published by this step |

Not built: template (free) videos, subtitles, logo end card, own voiceover (Kokoro), 4K pricing.
FFmpeg is a separate GPL binary run as a program, not linked into iGerald's code.

## Internal provider interface (what the unified platform calls)

The master prompt's conceptual operations map to the adapter contract in
`packages/integrations/src/contract.ts`. A method exists on an adapter only where the provider
really supports it; everything else reports a capability state instead of pretending.

| Conceptual operation | Contract method | Meta native | Zernio (optional) | Notes |
|---|---|---|---|---|
| connectAccount | `buildAuthorizationUrl` + `exchangeAuthorizationCode` / `connectWithCredentials` | ✅ | ✅ | owner picks assets per brand |
| disconnectAccount | `revoke` + `disconnectAccount` (core) | ✅ | ✅ | |
| getConnectionStatus | `verifyConnection` | ✅ | ✅ | re-checked every 6 h |
| listCapabilities | `discoverCapabilities` | ✅ | ✅ | from granted scopes |
| publishPost / schedulePost | `validatePost` + `publish` (scheduling = this app's queue) | ✅ | ✅ | one execution provider per account |
| getPublicationStatus | `getPublishStatus` / `findRecentPost` | ✅ | ✅ | check-before-resend |
| getAnalytics | `fetchMetrics` | ✅ (optional scopes) | ✅ | absent metric = empty |
| receiveWebhook | `/api/webhooks/meta`, `/api/webhooks/zernio` | ✅ comments, feed | ✅ | signature verified |
| listConversations | `fetchInbox` / `fetchComments` | comments ✅ · DMs need approval | ✅ | |
| sendAuthorizedReply | `replyComment` / `sendPrivateReply` / `sendMessage` | ✅ private reply, comment reply | ✅ | one private reply per comment |
| getAdvertisingAccounts | `syncAdAccounts` (core) | ❌ not built | ✅ read | native Marketing adapter planned |
| createCampaign | — | ❌ | ❌ disabled | drafts + confirmation exist; write path off |
| getCampaignStatus | `syncAdAccounts` | ❌ | ✅ read | |

Networks with no adapter in this repository: TikTok, LinkedIn, YouTube, X, Threads, Pinterest.
Candidates for them are listed in `docs/audit/phase-0-audit.md` (Social SDK direct adapters in
process, or Postiz as a separate optional provider).
