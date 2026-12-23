# Discovery sources: state, activation, and what was read (Update 011 §6)

The page **Integrations → Discovery and research sources** shows this live from records. This file records what
the wording rests on. Nothing was applied for, accepted or paid on the Founder's behalf.

| Source | State in code | What decides the state | Founder action |
|---|---|---|---|
| Technology feeds | Implemented → verified when a run returns items | `DiscoveryRun` rows | None |
| Hacker News | same | same | None |
| arXiv | same | same | None |
| Hugging Face Hub | same (public data, no account) | same | None |
| GitHub | Implemented without a token; Connected once a token is accepted | `github.token` (encrypted) checked against GitHub's `rate_limit` | Optional: create a fine-grained token with no permissions and paste it |
| YouTube Data API | Credentials required | `youtube.apiKey` (encrypted) checked against YouTube | Create an API key restricted to YouTube Data API v3 and paste it |
| Reddit | Approval required | Approved application's id and secret | Ask Reddit for an agreement; see note |
| Instagram hashtag search | Approval required (adapter written, never spoken to Meta) | Token + account id checked against `recently_searched_hashtags` | Meta App Review for Instagram Public Content Access + instagram_basic |
| TikTok Social MCP | Unavailable | — | None possible |
| TikTok approved discovery | Unavailable for a commercial product | — | None possible |

## What was read, and when (23 December 2026)

- **Instagram.** Meta's Hashtag Search page (updated 18 November 2026): App Review is required for the feature
  *Instagram Public Content Access* and the permission `instagram_basic`; 30 unique hashtags per account in a rolling
  seven days, and `top_media`/`recent_media` count against it; from 16 February 2027 `top_media` changes (200 results
  per query, Reels included). Meta's feature page lists the allowed uses; the prepared application text uses one of them.
- **TikTok.** TikTok's Research Tools page and FAQ: applicants must be independent of commercial interests and work
  on a non-commercial basis; a developer account alone gives no access. Trade coverage of December 2026 describes
  TikTok's official MCP server as the TikTok for Business server for advertising. No official TikTok MCP server for
  discovering public videos was found. Unofficial "TikTok MCP" servers were not used.
- **Reddit.** Reddit's own announcement (11 November 2025): every new API use needs approval first. Two trade
  publications report that new requests for public API access stopped on 31 October 2026. This last point was **not**
  read on Reddit's own pages.
- **YouTube.** Quota figures (10,000 units a day, 100 per search) are from Update 010's reading and were not re-read today.
- **GitHub.** 60 requests an hour without a token and 5,000 with one are GitHub's long-standing published limits; not re-read today.

## Honest limits

- The Instagram adapter was written from Meta's reference pages. It has never received an answer from Meta; a test
  against a stand-in server would prove our parsing, not Meta's acceptance, and earns no "verified".
- The app does not delete old references by itself. Both application texts carry a bracketed reminder to state a
  retention period; Meta's review asks about deletion.
- Social trend discovery is **not** operational: no social source (YouTube, Reddit, Instagram, TikTok) has returned
  a result. What works today is technology and research discovery (feeds, Hacker News, arXiv, Hugging Face, GitHub).
