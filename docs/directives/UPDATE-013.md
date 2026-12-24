IGERALD SOCIAL MANAGER
UPDATE 013 — PRODUCT COMPLETION AND IMMEDIATE DEPLOYMENT

PRIORITY: MAKE THE APPLICATION USABLE TODAY.

This directive supersedes conflicting development
priorities from previous updates.

Preserve existing working functionality.

Repository: codepheonix/spagnol
Branch: feature/ai-content-growth-engine

Work exclusively on Social Media Manager.

Do not modify iGerald Business OS.

==================================================
1. FOUNDER DECISION
==================================================

The Founder accepts the explanatory direction of
the RAG educational video as a usable starting point.

Stop spending development sessions manually producing
individual demonstration videos.

Stop expanding the product scope unnecessarily.

The Founder wants to start using the actual application.

The essential product consists of four steps:

DISCOVER
GENERATE
EDIT
PUBLISH

Complete these four steps end to end.

Then deploy the application.

All other enhancements may continue after the
application is operational.

==================================================
2. INSPECT BEFORE IMPLEMENTING
==================================================

Inspect the existing repository, current branch,
database migrations, provider integrations, screens,
MCP implementation and publishing infrastructure.

Reuse everything that already works.

Do not rebuild working functionality.

Identify the shortest reliable route to a usable
production application.

Fix missing functionality directly.

Do not stop after producing a development plan.

==================================================
3. DISCOVER
==================================================

Create one prominent Discover Trends page.

The user must have two options.

OPTION A — SEARCH AUTOMATICALLY

The user enters a topic.

Examples:

Hermes Agent
Local AI
Qwen
DeepSeek
AI agents
Claude
Strata
Programming
3D configurators
Artificial intelligence
Business automation

The application searches available authorised sources.

Prioritise YouTube discovery first.

Support Instagram, TikTok and Reddit through
available approved integrations.

Allow filtering by:

Platform
Language
Country
Publication date
Video duration
Available native view counts
Topic

Display real results with:

Thumbnail
Title
Creator
Original URL
Publication date
Available native engagement figures
Video duration
Preview where permitted

Each result must have prominent buttons:

WATCH ORIGINAL
USE THIS VIDEO
SAVE REFERENCE

The user must be able to see the actual reference
before deciding to generate anything.

Do not automatically generate content before the
user selects a reference in manual mode.

OPTION B — PASTE A LINK

The user independently finds a successful video.

The user copies its URL and pastes it inside
Social Media Manager.

Provide a prominent input:

"Paste a YouTube, Instagram or TikTok link"

Retrieve available reference information.

Display the original video through permitted embedding
or provide a direct original-video link.

Allow authorised reference footage, transcripts
and supplementary files where needed.

This option must remain available even when automated
trend discovery is unavailable.

Do not block the entire application because one
discovery provider requires credentials.

==================================================
4. GENERATE
==================================================

When the user selects USE THIS VIDEO, open the
AI Content Studio with that reference attached.

Analyse the accessible reference material.

Identify:

Subject
Opening hook
Educational approach
Storytelling structure
Presentation style
Scene progression
Editing rhythm
Visual techniques
Demonstrations
Conclusion

Clearly distinguish actual footage analysis from
metadata-only analysis.

Never claim to have watched inaccessible footage.

Provide the following input:

"How would you like to create your version?"

The user may enter instructions or leave it empty
and allow AI Brain to propose an original adaptation.

Example:

"Create our own version of this tutorial.
Make it more explanatory, use original demonstrations
and produce English and Italian editions."

Generate original content inspired by the successful
reference.

Do not copy protected footage, scripts, branding,
individual identities or voices without authorisation.

Use the existing video generation engine.

Preserve the accepted recorded lesson and RAG
educational presentation approach.

Select the production format that best suits
the selected reference.

Provide options for:

English
Italian
Both languages

Instagram Reel
TikTok video
YouTube Short
YouTube long-form
LinkedIn post
LinkedIn carousel
Facebook post

Allow users to choose multiple outputs.

Provide a GENERATE button.

Show real generation progress, failures, retries,
cost estimates and playable results.

==================================================
5. EDIT
==================================================

Every generated video must remain editable.

The user must be able to continue modifying a video
until satisfied.

Provide:

Video preview
Original reference preview or link
Editable script
Editable scenes
Editable captions
Editable narration
Editable duration
Editable thumbnail
Editable platform description

Provide a conversational editing input:

"Tell AI what you want to change."

Examples:

Make the introduction more engaging.

Make the explanation more technical.

Explain this concept for beginners.

Replace scene three.

Change the background.

Make the subtitles larger.

Use a faster editing rhythm.

Make the video more similar to the reference's pacing.

Add another practical demonstration.

Create an Italian edition.

Make this suitable for TikTok.

Regenerate only the selected scene where possible.

Preserve previous versions.

Provide:

Undo
Redo
Restore previous version
Compare versions
Regenerate
Save draft
Download MP4
Approve

Do not impose an arbitrary revision count.

Respect configured spending and storage limits.

The user chooses the final version.

==================================================
6. PUBLISH
==================================================

Create a single publishing screen.

Display all connected social media accounts.

The user must be able to assign different generated
content to each respective platform.

Example:

Instagram -> Instagram Reel version 3
TikTok -> TikTok video version 5
YouTube -> YouTube Short version 2
LinkedIn -> LinkedIn educational commercial post
Facebook -> Facebook adaptation

Provide:

POST NOW
SCHEDULE
SAVE DRAFT
PUBLISH ALL SELECTED

Allow independent publication dates and times.

Use Europe/Rome by default.

Integrate the existing publishing provider and
existing connected accounts.

Verify actual available publishing capabilities.

Implement missing supported publishing operations.

If one platform fails, preserve successful
publications and retry only the failed destination.

Prevent duplicate posts.

Display actual publication receipts and URLs
where available.

Never display a false success message.

Do not publish test content publicly during development.

The Founder will initiate the first actual publication
from the completed application.

==================================================
7. SOCIAL MEDIA OBJECTIVES
==================================================

Instagram, TikTok and YouTube:

Primary objective is audience growth.

Prioritise:

Followers
Subscribers
Shares
Saves
Watch time
Educational value
Technology discovery

Do not turn every educational video into a sales pitch.

LinkedIn:

Primary objective is business acquisition.

Prioritise:

Pricing requests
Quotation requests
Consultations
Business enquiries
Professional credibility
Commercial opportunities

Generate LinkedIn content independently when needed.

==================================================
8. MCP AND AI PROVIDERS
==================================================

Complete the existing MCP integration.

Allow compatible Claude, ChatGPT and Codex
environments to control the application through
authorised tools.

The user must also be able to perform every essential
operation directly inside the application without MCP.

Support existing configured AI providers:

OpenRouter
Claude
OpenAI
Other implemented providers

Provide a simple settings page for:

API credentials
Model selection
Test connection
Spending limits

Do not require a personal computer to remain online.

Do not make the application's entire deployment
dependent on an optional AI provider.

Do not assume consumer subscriptions provide API credits.

==================================================
9. AUTOMATIC MODE
==================================================

Preserve the existing Continuous Channel.

Allow the user to configure:

Topics
Platforms
Accounts
Languages
Posting frequency
Specific publication days
Publication times
Approval requirements

The application should be able to perform:

Discover
Select
Generate
Review
Schedule
Publish
Learn from results

Keep automatic mode configurable and disabled until
the Founder enables it.

The immediate priority is the usable manual workflow.

Do not delay deployment because advanced autonomous
features are unfinished.

==================================================
10. DEPLOYMENT IS NOW A PRIORITY
==================================================

The Founder wants to start using this application today.

Investigate the current Vercel deployment and the
reported Payment Required response.

Determine whether the existing deployment can be
restored without additional expenditure.

If Vercel is unavailable or has exceeded its available
resources, prioritise deploying the project to Cloudflare.

Inspect actual Cloudflare account availability,
compatibility and remaining quotas.

Consider:

Cloudflare Workers
Cloudflare R2
Cloudflare Queues
Cloudflare Cron Triggers
Cloudflare Workflows
Supported Next.js deployment adapters

Preserve the existing PostgreSQL/Supabase database
where compatible.

Keep heavy rendering in a compatible execution
environment.

Do not unnecessarily rewrite the application.

Do not purchase infrastructure or subscriptions
without explicit approval.

The Founder authorises deployment of the completed
Social Media Manager for personal use within existing
authorised infrastructure and available free resources.

Before changing production:

- Back up existing data.
- Verify additive migrations.
- Verify authentication.
- Verify workspace isolation.
- Verify existing social account connections.
- Verify rollback.
- Preserve existing application data.

Use a non-destructive deployment route.

Do not delete the previous Vercel project.

Do not destroy existing connected accounts.

Do not change unrelated infrastructure.

If a provider login, additional charge or irreversible
migration requires Founder action, explain exactly
what is needed and continue all independent work.

==================================================
11. MINIMUM ACCEPTANCE TEST BEFORE GOING LIVE
==================================================

Demonstrate the following real application journey:

1. Log in.
2. Open Discover Trends.
3. Search a technology topic.
4. Display real available reference results.
5. Paste a video URL manually.
6. Select a reference.
7. Generate an original video.
8. Play the generated video.
9. Modify it through a prompt.
10. Generate a revised version.
11. Restore a previous version.
12. Generate an alternative platform edition.
13. Select connected accounts.
14. Prepare different posts for different networks.
15. Rehearse scheduling and publication.
16. Verify that nothing was publicly sent.
17. Deploy the application.
18. Repeat essential smoke tests on the hosted URL.

A missing provider or credential must be displayed
honestly in the application.

Do not simulate real provider functionality and
describe it as working.

Do not require every future enhancement to be
complete before releasing the usable features.

==================================================
12. FINAL DELIVERY
==================================================

Return:

1. The working hosted application URL.
2. The deployment provider.
3. Working functionality.
4. Any unavailable functionality.
5. Remaining credentials required.
6. Where the Founder should enter those credentials.
7. How to connect Claude through MCP.
8. How to discover a trending video.
9. How to generate and modify a video.
10. How to publish to selected accounts.
11. Deployment and test evidence.
12. Actual additional costs, if any.

Do not return another long architectural proposal
instead of implementing the application.

Do not spend hours generating standalone sample videos.

Do not stop at documentation.

Do not modify Business OS.

Do not publish content publicly on the Founder's
behalf during testing.

Complete the product workflow and deployment.

The Founder wants to start using the application.

END UPDATE 013.