# Finding popular videos: official routes and data providers (22 December 2026)

Read from the platforms' own documentation and from public price pages on 22 December 2026. No
account was created and nothing was bought. This corrects Update 002, which said TikTok and
Instagram had no official route: they have limited ones.

## Official routes

| Platform | Route | What it returns | What it does not | What it needs |
|---|---|---|---|---|
| YouTube and Shorts | YouTube Data API v3 | search by words, country and period; views, likes, comments, length, date | nothing may be derived into new metrics; data kept at most 30 days; videos may not be downloaded | a free Google API key. **Built**, waiting for a key |
| TikTok | TikTok API for Business, Discovery API: `/discovery/trending_list/` and `/discovery/video_list/` | the 200 most popular hashtags by country, category and period; the top 20 trending videos of a hashtag with id, embed link and share link, ranked by TikTok | view, like and share counts | a TikTok for Business developer app approved by TikTok, the Discovery permission, and an advertiser account that authorises it. Not built |
| TikTok | Research API | detailed public data | commercial use is not allowed | academic or non-profit approval. Not usable |
| Instagram | Hashtag search, `top_media` | the top public posts of a hashtag with like and comment counts | view counts, the author's name; 30 hashtags per 7 days per account | a Meta app with the "Instagram Public Content Access" feature approved in App Review. Not built |
| Instagram | Business Discovery | for a professional account **you name**: its public posts with views, likes, comments | search across accounts | a Meta app with Facebook Login and a connected Instagram professional account. Not built |
| Facebook | none found | | search of other pages' Reels | the Meta Ad Library was not examined |

Shown in the app as: YouTube "needs a key", TikTok and Instagram "not built yet" with these facts,
Facebook "not available". Adding a link or your own file works for all four.

## Commercial data providers

These sell data collected mostly from public pages, without the platform's permission. That can
break the platforms' terms and privacy law, and the figures are not the platform's own. None is
connected. Prices are the public starting prices seen on 22 December 2026.

| Provider | From | Method | Note |
|---|---|---|---|
| Phyllo | $199 a month | creators connect their own accounts | consent-based; does not find strangers' videos |
| EnsembleData | $100 a month | public-page collection | TikTok, Instagram, YouTube |
| Data365 | 300 euro a month | public-page collection | |
| Modash Discovery API | $16,200 a year | influencer database | aimed at agencies |
| Bright Data | $49 a month | public-page collection | general scraping platform |
| Apify | $29 a month | public-page collection, per actor | quality depends on each actor |

## Recommendation

1. Add the free YouTube key: discovery with real figures works the same day.
2. For TikTok, apply for a TikTok for Business developer app with the Discovery permission. It shows
   what is trending, without counts, so the app will show rank and never a number.
3. For Instagram, the Meta app already planned for publishing can also request "Instagram Public
   Content Access". Likes and comments only.
4. Do not connect a scraping provider without legal advice. If one is ever approved, its figures
   must be labelled with its name as their source.
