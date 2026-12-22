# LinkedIn: publishing a PDF carousel, and what can be researched (Update 004)

Checked on 22 December 2026 against the published documentation. Nothing here was tried against a
real LinkedIn account, so every line is "documented", not "verified".

## Can a PDF carousel be published by a program?

**LinkedIn itself: yes, it is documented.** A "carousel" in the feed is a document post. LinkedIn's
Posts API creates one in two steps: the file is uploaded through the Documents API, which returns a
document identifier, and a post is then created that refers to it. The sponsored "Carousel" content
type is a different thing and is for adverts only.

- Documents API: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/documents-api
- Posts API: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api

Using it directly needs a LinkedIn developer app with Community Management access, which LinkedIn
grants on application.

**The gateways the app can use:**

| Route | Document posts | Source | State in iGerald |
|---|---|---|---|
| Zernio | Documented: its LinkedIn page lists text, image, video, document and poll posts | https://docs.zernio.com/platforms/linkedin | Adapter exists; it does **not** send documents yet |
| BrightBean Studio | Not stated in the API reference that was read on 18 December | `docs/` and the project's BrightBean note | Adapter exists; no document support |
| Native LinkedIn | Documented (above) | Microsoft Learn | No native LinkedIn adapter is built |

**What the app does today.** No adapter declares the capability `publish_document`, so the
capability matrix marks every LinkedIn PDF carousel as **export**. The Autopilot screen gives the PDF
and each page as an image to download, with the post text, and the owner uploads the PDF in
LinkedIn ("Add a document"). The app never shows a Publish button for it.

**To make it publish directly** (not done; needs a connected LinkedIn account to prove it):
1. Add `publish_document` to the adapter contract and to the Zernio adapter (upload the PDF as
   media, create the post with it).
2. Publish once to a real account, keep the remote id as evidence, and only then mark it
   `LIVE_VERIFIED` in `docs/integrations/provider-capabilities.md`.

## What can be researched about LinkedIn content

| Source | Permitted | What it gives |
|---|---|---|
| The workspace's own posts and their figures, through the connected account | Yes | Real performance of the owner's own content. Used by "previous performance" once an account is connected and has history |
| Public articles, company blogs and newsletters by RSS | Yes | Subjects and how they are framed. Stored as research with the source and date |
| LinkedIn pages the owner pastes in as references | Yes, as a reference the owner supplies | Read as text only |
| Other people's posts and their likes, comments and reach | **No official source.** LinkedIn's API does not give other members' post figures, and its terms forbid collecting them with a browser robot | Not collected. The app never shows figures for other people's LinkedIn posts |

So "which document posts perform well on LinkedIn" cannot be measured from outside by a permitted
route. The LinkedIn agent works from: the owner's own results (when there are any), the subjects in
the research feeds, the business knowledge, and the rules of the format (one idea per page, a cover
that says who it is for, a last page with one action). Where a claim about performance would need
data the app does not have, the plan says so instead of inventing a figure.
