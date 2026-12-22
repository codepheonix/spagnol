# Where references can come from (Update 006, section 4)

Checked on 22 December 2026 against each platform's own documentation where it could be opened, and against
recent write-ups where it could not. "Built" means the app reads it today; "Documented" means it exists but
needs a key, an approval or a contract the workspace does not have. Nothing here bypasses a login, a rate limit
or a term of use. An RSS article is news; it is never counted as a trending video.

| Source | Official route | What it gives | Limits and terms | State in iGerald |
|---|---|---|---|---|
| YouTube Data API v3 | API key from a Google Cloud project | Search by keyword and order, video statistics (views, likes, comments), duration, channel, dates | Free. Default 10,000 units a day; `search.list` has its own bucket of 100 calls a day; more needs a compliance audit. Figures must be shown as YouTube's and not stored beyond what the terms allow (refresh or delete within 30 days) | **Built, waiting for a key.** With a key: search, statistics and duration. Source: developers.google.com/youtube/v3/determine_quota_cost |
| YouTube channel feed | Public Atom feed per channel | The channel's latest 15 videos with title, date, description and view count | No key. No search, no duration | **Built and run on 22 Dec 2026** (`youtube:channel:`): 15 videos read from one channel with views and ratings |
| YouTube, TikTok, Vimeo oEmbed | Public oEmbed endpoint of each platform | For a URL the owner pastes: title, creator, thumbnail | No key. No figures, no duration | **Built** (`url:`). YouTube answered in a test request; TikTok and Vimeo were not called |
| Instagram hashtag search | Instagram API with Facebook Login, a connected Business or Creator account, App Review for "Instagram Public Content Access" | Top and recent public media for a hashtag, with like and comment counts | 30 unique hashtags per account in a rolling 7 days; no usernames; no Stories; from 16 February 2027 `top_media` returns at most 200 results and includes Reels | **Not built.** Needs the owner's Meta app to pass App Review. Source: developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search |
| Instagram business discovery | Same API | Public figures of another Business account, by username | Same approval | Not built |
| TikTok Research API | Application by an eligible researcher | Public videos and figures | **Not available to a business.** Academic and not-for-profit research only; commercial use is forbidden by its terms. Source: developers.tiktok.com/products/research-api, research-api-faq |
| TikTok Commercial Content API | Application | Adverts and paid content shown in Europe | Gated; for transparency research, not for trend discovery | Not built |
| TikTok Creative Center | Website | Trending hashtags, songs, top adverts | No public API; often behind a login. The owner can look and paste URLs | Not built; owner-provided URLs only |
| LinkedIn | Community Management API | The workspace's own posts and their figures | No endpoint returns other members' posts or impressions; collecting them with a browser robot is against LinkedIn's terms | **Own posts only** (once an account is connected). Other people's posts: only URLs the owner pastes, stored as "creator-reported" |
| Reddit Data API | OAuth app, approval | Posts, scores, comments | Free tier is for approved **non-commercial** use (100 queries a minute per client); commercial use needs a contract with Reddit; unauthenticated access is reported blocked since 30 May 2026; new free requests reported closed on 31 October 2026 | **Not built.** A commercial product may not use the free tier |
| Hacker News | Official Firebase API and the Algolia search API | Stories with points, comments and dates; search by keyword over all years | Free, no key | **Built and run on 22 Dec 2026** (`hn:search:`, `hn:best:`): 60 stories read. Stories under ten points are not filed as "getting attention" |
| GitHub | REST API | Repositories by topic or keyword with stars, creation and push dates; releases | Free. 60 requests an hour without a token, 10 search requests a minute. "Trending" has no API; the app uses search by creation date and stars | **Built and run on 22 Dec 2026** for search (`github:new:`, `github:top:`): 30 repositories read with stars, forks and licence. **Releases (`github:releases:`) are built but answered 403 in the run**: the hourly allowance for requests without a token was used up on a shared address. Not retried with a token, because none was given |
| Hugging Face | Hub API | Models by trending score, downloads, likes, dates, licence | Free, no key | **Built and run on 22 Dec 2026** (`hf:trending:`, `hf:top:`): 20 models read |
| Product Hunt | GraphQL API v2, token | Launches and votes | **"Must not be used for commercial purposes"** without Product Hunt's permission (producthunt.com/v2/docs). A public Atom feed of launches exists | API not built. The public feed can be added as an ordinary feed |
| Google Trends | Trends API (alpha) | Search interest over five years, by region | Approved alpha testers only (developers.google.com/search/apis/trends) | Not built. The owner can apply |
| Official AI provider announcements | RSS and Atom feeds | News | Free | **Built and run** (Update 004) |
| Owner-provided reference footage | Upload in the Footage library, marked "reference, authorised" | The file itself | Only what the owner has the right to analyse | **Built in Update 003** (Viral Intelligence). No file was uploaded in this update, so nothing was analysed: every reference on the Research board says "Details only" |

## What this means for the research board

- **Figures the app can verify today, with no key:** YouTube views from channel feeds, Hacker News points,
  GitHub stars, Hugging Face downloads and likes. Each figure is stored with its source and the day it was read.
- **Million-view video references** can be confirmed only for channels the owner lists (channel feed) or, with a
  YouTube key, by search. The app does not guess which videos are popular.
- **Instagram, TikTok and LinkedIn references** can only be URLs the owner pastes. The app stores title, creator
  and thumbnail from oEmbed where the platform offers it, marks them "metadata only", and stores any figure the
  owner types as "reported by the owner on <date>", never as verified.
- **Recent or evergreen:** a reference published in the last 30 days is "recent". An older one with high figures
  is "evergreen". Only "recent" references may support a sentence that says something is trending now.
- **Inspected or not:** a reference is "inspected" only when the app analysed the actual file (owner-supplied
  footage or the workspace's own videos). Downloading another creator's video from a platform to analyse it is
  against those platforms' terms and is not done.


## Evidence of the run (22 December 2026, local test workspace)
16 sources were read once. 13 answered: 12 + 12 + 12 + 12 + 12 stories from Hacker News, 10 + 10 + 10 repositories from GitHub,
10 + 10 models from Hugging Face, 15 videos from one YouTube channel feed, and 2 links added by hand. 3 failed and
said why (GitHub releases, 403). 223 references were kept; 9 Hacker News stories with fewer than ten points were then
removed, and the rule now refuses them at the source. The list is in the acceptance package (`references.json`).
