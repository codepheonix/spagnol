# Update 017 and 017-B: status (27 December 2026)

| Capability | State | Note |
|---|---|---|
| YouTube search | REQUIRES CREDENTIALS | Google key made and limited to this API and the server's address; the owner pastes it once |
| Watching a YouTube video (Gemini) | REQUIRES CREDENTIALS | Built and tested with a stand-in; the owner's key is needed |
| TikTok trends | REQUIRES CREDENTIALS | Built; TikTok registered the app; the owner signs in once. The shape of its answers is not known before that |
| Instagram, named creators | REQUIRES CREDENTIALS | Own Meta app and a Facebook Page linked to the Instagram account |
| Instagram, hashtag search | REQUIRES PLATFORM APPROVAL | Meta: Instagram Public Content Access |
| LinkedIn search by the app | NOT SUPPORTED | No permitted interface. Assistants search the public web and hand links in |
| Reddit | REQUIRES PLATFORM APPROVAL | Hacker News is shown beside it under its own name |
| LinkedIn personal | WORKING | Two real posts on 21 and 22 December |
| LinkedIn company page | REQUIRES CREDENTIALS | Both destinations are built; the page must be added in BrightBean |
| Instagram, TikTok, YouTube publishing | connected, never used | No real post yet |

## The trial video that failed
Reproduced with the sample "demo-1": the only failed check was "words readable on a phone" (71 % of the words too small, limit 15 %).
The sample shows a whole web page shrunk inside a laptop. The check was right and was not changed. The production style
("explained with diagrams") passes it. Two real weaknesses were found and repaired: a one-pass sound level that could miss its
target, and voice lines that were not tried again.
