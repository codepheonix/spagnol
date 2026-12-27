# Update 017 and 017-B: status (27 December 2026)

| Capability | State | Note |
|---|---|---|
| YouTube search | WORKING | 27 Dec 15:31 UTC: nine searches on production, 20 real videos each |
| Watching a YouTube video (Gemini) | WORKING | 27 Dec 19:33 UTC on production: 614 of 614 seconds, 12 timed scenes, 55,913 tokens, $0 |
| TikTok trends | WORKING | 27 Dec on production: 20 searches on "AI agents", 20 trending in Italy. Hashtag suggestions refused: the sign-in lacks a right TikTok does not name. Other people's videos by subject: NOT SUPPORTED by TikTok |
| Instagram, named creators | REQUIRES CREDENTIALS | Own Meta app and a Facebook Page linked to the Instagram account |
| Instagram, hashtag search | REQUIRES PLATFORM APPROVAL | Meta: Instagram Public Content Access |
| LinkedIn search by the app | NOT SUPPORTED | No permitted interface. Assistants search the public web and hand links in |
| Reddit | REQUIRES PLATFORM APPROVAL | Hacker News is shown beside it under its own name |
| LinkedIn personal | WORKING | Two real posts on 21 and 22 December |
| LinkedIn company page | REQUIRES CREDENTIALS | BrightBean's hosted service has no company pages (LinkedIn's approval pending). Route: Zernio, first two accounts free |
| Instagram, TikTok, YouTube publishing | connected, never used | No real post yet |

## The trial video that failed
Reproduced with the sample "demo-1": the only failed check was "words readable on a phone" (71 % of the words too small, limit 15 %).
The sample shows a whole web page shrunk inside a laptop. The check was right and was not changed. The production style
("explained with diagrams") passes it. Two real weaknesses were found and repaired: a one-pass sound level that could miss its
target, and voice lines that were not tried again.

## First full run on production (27 December 2026, 15:28 to 17:08 UTC)
Reference: a real YouTube tutorial found by the app. Written by an assistant through `/api/mcp`, every figure found by the app on the page it came from.
- Ten pieces: Instagram, TikTok, YouTube, LinkedIn personal and LinkedIn company, each in English and Italian. Written separately, not translated.
- All ten passed every check: four LinkedIn posts and six videos.
- Refused on the way, and repaired without changing a limit: sources could not be handed in by an older connection; a finished diagram stood
  still for 7 s (limit 5 s); "64.000" heard for "sessantaquattromila" was counted as a different word.
- Nothing was published: no post record and no publishing attempt that day. Publishing is on hold. Cost: $0.
- Not shown yet: a video watched by Gemini (needs the owner's key), the company page as a real destination, a post on Instagram, TikTok or YouTube.
