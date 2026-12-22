# AI video generators: what was verified (22 December 2026)

Read from each provider's own documentation or public price list on 22 December 2026. Nothing here
was bought and no paid request was sent. Prices change; the app asks OpenRouter and Higgsfield for
the live price before every clip and refuses a clip whose price it cannot verify.

## How the app uses them

One interface (`packages/core/src/generators.ts`): `models`, `price`, `submit`, `poll`. Adding a
provider is one entry. Every outside provider is **off** until the owner turns it on, and the monthly
limit starts at **$0**. A clip is priced first, and sent only after the owner confirms that exact
price with a recently entered password. A send with an unknown outcome is never repeated.

| Mode in AI Video Studio | Pictures come from | Cost |
|---|---|---|
| Free, on my computer | the owner's clips, the workspace's website filmed live, demonstration scenes | none |
| Stock footage | adds Pexels and Pixabay (free keys) | none |
| Local AI clips | clips made by an open model on the owner's graphics card | electricity |
| Paid AI clips | clips the owner bought on the Footage page | per clip, approved one by one |
| Everything I have | own clips, then AI clips, then stock | as above |

Making a video never buys a clip. A scene with no fitting picture stops the video with "Needs footage".

## Outside services

| Provider | API verified | Price seen | Notes | Adapter |
|---|---|---|---|---|
| OpenRouter video | `GET /api/v1/videos/models` (public list, 36 models), `POST /api/v1/videos`, poll by id | per model, e.g. Veo 3.1 Lite $0.03/s silent at 720p, Veo 3.1 Fast $0.08/s, Veo 3.1 $0.20/s, Wan 3.0 $0.05 / $0.10 / $0.20 per second at 480p / 720p / 1080p, Runway Gen-4.5 $0.12/s, Hailuo 3 $0.13/s, Grok Imagine Video 1.5 Lite $0.02/s | one key reaches many models; some models are priced per token, and those are refused because no per-second price can be shown | written, tested against a stand-in server, **never run with a real key** |
| Runway | `POST /v1/text_to_video` (model `gen4.5`, 2 to 10 s, 1280:720 or 720:1280), `GET /v1/tasks/{id}`, header `X-Runway-Version: 2024-11-06` | 12 credits per second at $0.01 a credit = $0.12/s, before sales tax | credits are bought in advance | written, not run with a key |
| Kling | `POST /text-to-video/kling-4.0` on `api-singapore.klingai.com`, `GET /tasks?task_ids=` | Kling 4.0 $0.157/s at 720p, $0.235/s at 1080p, $0.549/s at 4K; 4.0 Flash $0.094/s at 720p | results kept 30 days; supports an idempotency id | written, not run with a key |
| Higgsfield | `POST /{endpoint}` with `Idempotency-Key`, `POST /estimate/{endpoint}` returns the price in dollars | given by its own estimate for each request | prepaid balance, $5 minimum, expires after a year; failed and refused clips are not charged; files kept 7 days | written, not run with a key |
| Google Veo, direct | Veo 3.1 Preview left the Gemini API on 22 October 2026; the replacement is Gemini Omni Flash through `POST /v1beta/interactions` | no direct price could be verified | output carries a SynthID watermark; limits in the EEA on editing uploaded media | **no direct adapter**: reachable through OpenRouter, where the price is published |

Thirty seconds of AI video made of six 5-second clips would cost roughly $0.90 (Veo 3.1 Lite),
$3.60 (Runway Gen-4.5) or $4.71 (Kling 4.0 at 720p) at the prices above.

## Local, open models

| Model | Licence | Hardware | Status here |
|---|---|---|---|
| Wan 2.2 (through ComfyUI) | Apache-2.0 | a graphics card with 8 to 24 GB of memory depending on the variant; AMD documents it on Ryzen AI Max+ | not run: the build machine has 2 processor cores and no graphics card |
| LTX-Video 2.x (through ComfyUI) | free for commercial use below $10M yearly revenue; a paid licence above | a graphics card, 12 GB or more recommended | not run, same reason |
| ComfyUI | GPL-3.0 (run as a separate program; no code is copied into iGerald) | as the model needs | adapter **not built yet**: it would send the owner's exported workflow to `POST /prompt`, wait on `GET /history/{id}` and fetch the file from `GET /view` |

Until the ComfyUI adapter exists, a clip made locally is added to the Footage page as an upload
and the "Local AI clips" mode uses it.

## Not verified

- Whether each provider accepts every prompt (content rules differ) and how long a clip takes.
- Final charges: the adapters record the cost the provider reports, and none has reported one yet.
- Commercial-use terms of each model's output for each plan: read them before turning a provider on.
