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
