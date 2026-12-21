# AI providers

| Use | Where it is set | Providers | Stored |
|---|---|---|---|
| Drafts, Content brain research, Studio plans | Settings → AI drafts | Claude (Anthropic), OpenRouter, OpenAI-compatible endpoints (OpenAI, Ollama, LM Studio, others) | `SystemSetting ai.*`, key encrypted (AES-256-GCM) |
| Video clips (Mode B) | Settings → Video (OpenRouter) | OpenRouter video models | `video.openrouterKey`, encrypted |

Rules in code: keys never reach the browser or logs; Test tries the model on screen; Claude Opus 5.5 gets no
`temperature` and room for thinking inside `max_tokens`; a refused `temperature` is retried once without it.
Subscriptions (ChatGPT Plus, Claude Pro, Codex) are not API access — production calls use API keys or local endpoints.

Not built yet: provider priority and automatic fallback, daily/monthly budgets, token and cost dashboard, per-task
provider choice, local-only mode switch. A free→paid switch never happens silently (there is no automatic fallback).
