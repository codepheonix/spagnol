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

## Superclerk gateway (`packages/integrations/src/superclerk`, optional, replaceable)

Added 18 Dec 2026. Uses the owner's Superclerk API key (Settings → Superclerk, stored encrypted, checked with
`GET /v1/social/accounts` before saving). The person connecting needs no developer app and no Superclerk
account: Connect creates a hosted connect link (`POST /v1/connect/links`, `externalReference` = our single-use
OAuth state, `Idempotency-Key`), and on return the server reads the link back and refuses it unless the
reference matches and the status is `succeeded`. Nothing secret is stored per account; the account row keeps
Superclerk's account id. Publish = `POST /v1/social/posts` with `publishNow`, media through reserve → PUT → confirm,
the publish idempotency key sent as `Idempotency-Key`. `awaiting_creator` → processing, `outcome_unknown` → unknown
(the owner reviews; never re-sent blindly).

| Platform (Superclerk) | Connect | Publish here | Comments / DMs | Analytics | Status |
|---|---|---|---|---|---|
| LinkedIn | ✅ hosted | text, image, video | ❌ | account + post | IMPLEMENTED, not live-tested |
| Instagram | ✅ hosted | image, reel (media required) | ❌ | account + post | IMPLEMENTED, not live-tested |
| Facebook Page, Threads, X, Google Business | ✅ hosted | text + media | ❌ | account + post | IMPLEMENTED, not live-tested |
| YouTube | ✅ hosted | video (AI-made flag on by default) | ❌ | account + post | IMPLEMENTED, not live-tested |
| TikTok | ✅ hosted | `unsupported` by choice: TikTok posts go to the TikTok folders for manual posting | ❌ | account + post | IMPLEMENTED, not live-tested |

Known gaps: post analytics are keyed by the platform's post id while we store Superclerk's post id, so the
content brain's own-post learning does not read Superclerk posts yet. Social requests do not work in Superclerk
agency client workspaces, so one Superclerk workspace is used and iGerald's workspaces separate the accounts.
Superclerk publishes no per-account caps; its free key has rate limits of 120 requests/minute.
Tests: `superclerk.test.ts` (stand-in transport — proves our request shapes, not Superclerk's acceptance).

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
