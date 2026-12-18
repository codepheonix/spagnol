# BrightBean Platform — live read-only check (18 Dec 2026)

Run from the development workspace with the founder present; branch `brightbean-integration`, not deployed.
Nothing was published, scheduled, drafted or uploaded. No token, key or code is recorded here.

| Step | Result |
|---|---|
| Discovery `/.well-known/oauth-authorization-server` and protected-resource document | Live, matches the documentation (PKCE S256, dynamic registration, MCP resource) |
| Dynamic client registration with the production callback `https://igerald-social-manager.vercel.app/api/brightbean/callback` | Accepted: BrightBean lets a custom web app register |
| Connect screen | Showed "iGerald Social Manager wants to work in BrightBean", workspace iGerald, 4 channels; founder ticked all permissions and allowed |
| Return | State matched; `iss` = `https://api-platform.brightbean.xyz` |
| Code exchange (PKCE verifier) | OK; access token 1 h, refresh token received; scope included publish_directly and the five Chat permissions |
| `tools/list` | 38 tools, including the charged `social_generate_images` (iGerald refuses it in code) |
| `social_list_accounts` | LinkedIn @gerald egbuna (personal; no first comment), YouTube @gerald egbuna (video required), TikTok @egbunagerald (media "visual"), Instagram @igeraldit (first comment allowed) — all `connected`. No Facebook channel is connected in BrightBean yet |
| `social_get_analytics` | Instagram: followers 8, reach 0, impressions 0; YouTube: followers 0; LinkedIn and TikTok: no snapshot yet |
| `social_get_tiktok_creator_info` | canPost true; privacy levels PUBLIC_TO_EVERYONE, MUTUAL_FOLLOW_FRIENDS, SELF_ONLY; longest video 3600 s |
| Token refresh | Works and returns a new refresh token. Re-using the previous refresh token was still accepted once, and that silently invalidated the newest one — so concurrent refreshes end a connection. iGerald serializes refreshes with a row lock (tested). The test connection is spent; the founder can remove "iGerald Social Manager" under BrightBean → Settings → API & MCP → Connected apps, or it is replaced when iGerald connects again |

Corrections made from this run: TikTok accepts a photo carousel (up to 35 images) as well as one video; validation now uses each channel's own limits imported from BrightBean.

Not yet verified live: draft creation, media upload, publishing, status reconciliation, the in-app connect flow end to end (needs the deployment).
