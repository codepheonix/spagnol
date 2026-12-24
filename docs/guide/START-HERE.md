# iGerald Social Manager: the four steps

Discover → Generate → Edit → Publish. The four steps are the first group in the menu.

## 1. Discover a video
Menu → **1. Discover Trends**.
- **Paste a link** (always works): paste a YouTube, Instagram or TikTok address and press *Show this video*. YouTube videos can be previewed on the page; for the others press *Watch original*.
- **Search automatically**: type a topic, choose language, country, date, duration and a minimum of views, press *Search*. This needs the free YouTube key (below). Instagram, TikTok and Reddit show the state they are in and what they need.
- Each video has three buttons: **Watch original**, **Use this video**, **Save reference**. Nothing is generated until you press *Use this video*.

## 2. Generate
*Use this video* opens the **AI Content Studio** with the reference attached. The page says whether the reference is
"metadata only" (a link: the footage was not watched) or "footage analysed" (a file you own, measured).
- Write how you want your version, or leave it empty.
- Choose English, Italian or both; tick everything you want made (Reel, TikTok, Short, LinkedIn post, LinkedIn carousel, Facebook post).
- For videos choose *Explained with diagrams* or *Recorded lesson*.
- Press **Generate**. The next screen shows each step, its cost estimate for a paid model, failures and the results to play.

## 3. Edit
Menu → **3. Edit** → *Open and edit*. Under each finished piece, open **Change this piece**:
- **Tell AI what you want to change** → *Change it*. The present version is kept.
- **Edit the words**: script, narration, labels on screen, caption. Saving makes a new version.
- **Versions**: compare the present version with an earlier one and **Restore** it. A restore can be undone.
- **Regenerate**, **Download MP4**, then **Approve** (or reject with a reason).
Not available yet: changing the thumbnail, the background or the length by a control, and regenerating a single scene. Ask for them in words; the whole piece is made again.

## 4. Publish
Menu → **4. Publish**. Every connected account is a row.
- Choose what to post on each account and, if you want, a date and time (Europe/Rome).
- **Rehearse (sends nothing)** shows exactly what would go, where and when, and why a row could not go.
- **Post now**, **Schedule**, **Save draft**, or tick several accounts and **Publish all selected**.
- A piece shows *Published* only when the network returns its post; the receipt and link appear under *Scheduled and published*. A piece is never sent twice; a failed one is retried alone from its details page.

## Where to enter credentials
| What | Where | Needed for |
|---|---|---|
| Model key (OpenRouter, Claude, OpenAI) and spending limits | Menu → AI command center | Writing anything |
| YouTube Data API key (free) | Discover Trends, or Integrations → YouTube | Searching YouTube |
| GitHub token (free, optional) | Integrations → GitHub | Reliable release discovery |
| Social accounts | Social connections | Publishing |
| Video worker | Workers | Making videos |

## Connect Claude through MCP
Menu → Settings → **Assistant keys** → create a key for the workspace. Leave *Live* unticked to rehearse (nothing
is sent). The page shows the exact line to paste, of this form:

    claude mcp add --transport http igerald <app address>/api/mcp --header "Authorization: Bearer <key>"

Tools: `find_videos`, `save_reference`, `references`, `generate`, `status`, `change`, `versions`, `restore`,
`approve`, `schedule`, `publish`, `cancel`, `accounts`, `research`, `analytics`, `create_content`.
The same key works for any assistant that speaks MCP over HTTP with a bearer key; only Claude Code was used to write that line, and no other assistant was tried.

## Automatic mode
The Continuous channel is unchanged and stays off until you switch it on (Menu → Continuous channel).
