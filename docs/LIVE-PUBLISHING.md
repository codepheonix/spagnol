# Enabling live publishing

Written 23 December 2026 from a read-only look at production and from the code on
`feature/ai-content-growth-engine`. Nothing was published, deployed or changed to write this.

## What really publishes today (evidence, not capability tables)

| Network | Connected in production | Through | Really published so far | What that proves |
|---|---|---|---|---|
| LinkedIn | yes, 1 account | BrightBean | **2 text posts** (21 and 22 Dec), each confirmed by LinkedIn's own post id and link | Text posts work end to end |
| Instagram | yes, 1 account | BrightBean | nothing | Listing and analytics were read live; publishing only against a stand-in server |
| TikTok | yes, 1 account | BrightBean | nothing | As above. TikTok needs a privacy level per post |
| YouTube | yes, 1 account | BrightBean | nothing | Only against a stand-in server |
| Facebook, X, Threads, others | no | — | nothing | Not connected |

So, exactly: **LinkedIn text is live-proven. Every image, carousel and video publish, on every network, has
never run against the real service.** The app's own matrix (AI Brain → what can be published) marks a format
"publish" when the connected provider says it supports it; that is the provider's claim, not our evidence.
`LIVE_VERIFIED` in `docs/integrations/provider-capabilities.md` stays reserved for what has evidence.

## The order to switch things on

1. **Bring the site back.** On 23 December production answered "Payment required – DEPLOYMENT_DISABLED" (Vercel).
   Until the Vercel account is in order nothing publishes, old or new.
2. **Decide and authorise the deployment** of this branch (`docs/deploy/UPDATE-009-DEPLOY.md`). Not done.
3. **Give videos somewhere to be made.** Videos are filmed by a worker with Chrome, FFmpeg and the voice
   models. Vercel cannot do it. Today the only worker is the test machine. Production needs one always-on
   worker (a small rented server, 4 cores and 8 GB are enough for these lessons). Renting it is a spending
   decision that has not been taken. Without it, production can publish text and images and cannot make videos.
4. **Give writing a model.** Production has an AI provider saved. Lessons were written here by an 8B model on
   the test machine, slowly. For production set the model per role in Autopilot → Models, with a monthly limit.
   Paid use stays off until you set a limit above zero.
5. **Run one supervised first publish per network and per kind**, in this order, each one approved by you in
   the Approval Centre and watched until the network returns its id:
   LinkedIn image → LinkedIn video → Instagram image → Instagram reel → TikTok video → YouTube Short.
   Each success is recorded with its evidence and only then marked `LIVE_VERIFIED`.
   A failure shows the provider's own message on the post and nothing is retried blindly.
6. **Only then** consider a live assistant key (`docs/CLAUDE-CONNECT.md`) or full Autopilot. Both stay off by default.

## What protects a live account

- Nothing is published without an approval. Pieces that speak about the law always need a person.
- Quality control holds a piece on any critical check; a held piece cannot be approved.
- One queue schedules everything; a post interrupted mid-send is looked up at the provider before any retry.
- Autopilot → Stop withdraws scheduled pieces from Autopilot and blocks new ones, for people and for keys.
- Spending: monthly, daily and per-piece limits in Autopilot; an assistant key has its own monthly allowance.
- BrightBean's own limits apply (120 writes a minute; daily caps per channel).

## Not built

- Platform-side analytics collection for campaign pieces (the analytics tool answers `null` for metrics).
- Deleting a published post from inside the app.
- A second publishing provider as fallback. BrightBean is the only one connected.
