# AI providers

| Use | Where it is set | Providers | Stored |
|---|---|---|---|
| Drafts, Content brain research, Studio plans | Settings → AI drafts | Claude (Anthropic), OpenRouter, OpenAI-compatible endpoints (OpenAI, Ollama, LM Studio, others) | `SystemSetting ai.*`, key encrypted (AES-256-GCM) |
| Video clips (Mode B) | Settings → Video (OpenRouter) | OpenRouter video models | `video.openrouterKey`, encrypted |

Rules in code: keys never reach the browser or logs; Test tries the model on screen; Claude Opus 5.5 gets no
`temperature` and room for thinking inside `max_tokens`; a refused `temperature` is retried once without it.
Subscriptions (ChatGPT Plus, Claude Pro, Codex) are not API access — production calls use API keys or local endpoints.

## Update 003
- **OpenAI** is its own choice (`sk-proj-…` keys, `max_completion_tokens`). It needs an API key with credit; a ChatGPT subscription is not one.
- **A model on my own computer** (free): the hosted app cannot reach a private computer, so the local worker asks the
  model and returns the text (`write` jobs; `IGERALD_LLM_URL`, see `LOCAL-WORKER.md`). Any server that speaks the OpenAI
  chat format works (Ollama, llama.cpp, LM Studio). It writes AI Video Studio scripts, one video per request, held to a
  strict shape by a JSON schema, with one correction round. Research and post drafts still need an online provider.
- Every answer used for a video is kept with the project (`VideoProject.answers`: text, model, time), so a plan can be
  traced to the model that wrote it.
- Tested with real models: only the local one (`docs/test-evidence/2026-12-22-update-003.md`). OpenAI, Claude and
  OpenRouter are tested against stand-in servers; a real call needs the owner's key and their word to spend on it.

Not built yet: provider priority and automatic fallback, daily/monthly budgets, token and cost dashboard, per-task
provider choice, local-only mode switch. A free→paid switch never happens silently (there is no automatic fallback).

## Updates 004 and 005 — which model does which job in a campaign
Autopilot has one setting per role (`MODEL_ROLES` in `packages/core/src/campaign.ts`). Each role uses the
provider and model saved in Settings unless the owner routes it elsewhere on the Autopilot screen.

| Role | Used today | By |
|---|---|---|
| Strategic planning | Yes | The week's plan (one request) |
| Professional writing | Yes | Every piece (one request each) |
| Research | No model | Feeds and official APIs are read by code; titles and published figures only |
| Quality assurance | No model | Rules in `packages/core/src/qc.ts`. A model never approves its own claims |
| Creative direction, Italian language review | Not built | Shown as "for the owner to judge" on each piece |
| Video understanding | Not built | Research is marked `metadata`; nothing is said to have been watched |
| Image generation, video generation | Not used by campaigns | Designs are drawn by code; videos use real recordings and animated scenes. The paid video providers of Update 003 stay off |
| Voice synthesis | Yes, on the owner's computer | Kokoro, free |

Spending rules for a campaign:
- "Maximum expenditure" is 0 by default. At 0 only the model on the owner's computer may be used.
- A hosted provider (OpenRouter, OpenAI, Anthropic) is used only when its name is in the owner's approved list
  **and** the limit is above 0. Otherwise the campaign stops with a sentence saying which of the two is missing.
- Nothing switches provider by itself.

Not run with a real key in this update: OpenRouter, OpenAI and Anthropic for campaigns. The whole sample week
was written by a free model on the test computer (see `docs/test-evidence/2026-12-22-update-004.md`).
