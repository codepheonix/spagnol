# Discovery providers: what each one really gives (Update 010 §3)

Read on 23 December 2026. "Run" means a real call from the test installation that day; the rows are in `DiscoveryRun`
and on the Continuous channel screen. Nothing in this table was taken from a library's README.

| Provider | State on 23 Dec 2026 | How it is reached | What it gives | What it cannot give | What is needed |
|---|---|---|---|---|---|
| Technology feeds and official announcements (RSS/Atom) | **Available**, run | Public feeds, no key | Title, date, link of new articles | Readers, anything behind a login | Nothing |
| Hacker News | **Available**, run | Public search API (Algolia), no key | Stories with points and comments; "Ask HN" questions | Who voted; anything about an audience | Nothing |
| Hugging Face Hub | **Available**, run | `GET /api/models?author=…`, no key | Model name, publication date, licence tag, gated or open, downloads, likes | Benchmarks; whether a model is good | Nothing (a token only raises limits) |
| arXiv | **Available**, run | Public API (`export.arxiv.org`) | Title, authors, abstract, date | Whether a paper's claims hold | Nothing |
| GitHub releases | **Intermittent**: 7 of 9 runs refused with 403, 2 succeeded (21 found each) | REST API without a token | Release name, tag, date, notes of public projects | Private projects | A free personal token would lift the limit of 60 requests an hour and make it dependable |
| YouTube video discovery | **Credentials required**, not run | YouTube Data API v3 `search.list` | Title, channel, date, description, public view count on the day read | Watch time, retention, audience (those belong to the channel's owner) | An API key from Google Cloud. Free: 10,000 units a day; one search costs 100 units |
| Reddit discussions | **Approval and credentials required**, not run | Reddit Data API, application-only OAuth | Post titles, scores, comment counts | Private communities; anything outside the API | Reddit approves every new application, and commercial use needs a written agreement with no published price (sources below). PRAW is a Python client for the same API and gives no extra permission |
| Instagram discovery | **Approval required**, not built | Instagram Graph API: Hashtag Search (`top_media`, `recent_media`) and Business Discovery for accounts you name | Public media of a hashtag; the public posts of a named professional account | More than 30 hashtags in 7 days per account; Stories; search across accounts; anything through BrightBean | Meta App Review for "Instagram Public Content Access" and `instagram_basic`, with a professional account connected through Facebook Login. Meta lists the allowed uses (hashtag campaigns, sentiment about one's brand, contests); general trend discovery is not among them, so approval is uncertain |
| TikTok discovery | **Approval required**, not built | TikTok API for Business, Discovery API (`/discovery/trending_list/`, `/discovery/video_list/`) | The most popular hashtags and the top trending videos by country and period | Search by words; anything about one's audience | An approved TikTok for Business developer app. The Research API is for academic and non-profit use and may not be used commercially. TikTok's official MCP server (TikTok for Business, announced 13 May 2026) covers the Ads API, not public-video discovery. I found no official product named "TikTok Social MCP Server". Third-party servers either wrap the same official APIs for one's own account or scrape, which the directive rules out |

## What the directive names and what exists

- **PRAW**: a client library. Installing it gives no access; the application still needs Reddit's approval. Not installed.
- **TikTok Social MCP Server**: no official server by that name was found. The official one is for advertising.
- **Commercial providers** (not bought, not tried): data companies sell Reddit, TikTok and Instagram data per request
  (prices advertised from about $0.25 per 1,000 results). Most of them collect by scraping, which the platforms' terms
  forbid; using one would move the legal risk to iGerald. Recommendation: do not buy one. Ask for the official approvals instead.

The earlier research of 22 December (prices of commercial data providers, YouTube's rules on derived metrics and the 30-day limit on kept data) is in `docs/research/discovery-providers.md` and still stands.

## When a provider is missing

The cycle records it ("credentials required", "approval required") every time it runs and finds nothing. No feed
article is put in its place, and the director is told only what was really found.

## Sources

- Meta, Hashtag Search (updated 18 Nov 2026): https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/hashtag-search
- Meta, Instagram Public Content Access (updated 1 Jul 2026): https://developers.facebook.com/documentation/development/features-reference/instagram-public-content-access
- Reddit approval and commercial terms, secondary summaries (Reddit's own terms were not opened from this machine: Reddit answers 403 without credentials): https://data365.co/blog/reddit-api-pricing · https://apiserpent.com/blog/free-reddit-api
- TikTok's official MCP server, secondary descriptions (TikTok's own page was not opened): https://mcpplaygroundonline.com/mcp-servers/tiktok · https://mcpservers.org/servers/getmcpads-com/tiktok-ads-mcp-server
