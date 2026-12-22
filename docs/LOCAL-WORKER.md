# Render worker

Films, narrates and analyses videos. The hosted app keeps the queue; a worker connects out over HTTPS with
its own token, and no port is opened. A worker is any machine that runs it: **a cloud container is the
normal choice, so rendering goes on around the clock with every personal computer switched off.** Running
it on a machine of your own stays possible and is never required.

## As a cloud container (recommended)
```
docker build -f packages/creative/Dockerfile -t igerald-worker .
docker run -d --restart unless-stopped -e IGERALD_URL=https://… -e IGERALD_WORKER_TOKEN=igw_… igerald-worker
```
Any container host with 2 processors and 4 GB of memory will do; no graphics card is needed (3D scenes are
drawn by the processor). The image has not been deployed anywhere by this project: hosting it costs money,
so it waits for the owner's decision. The steps below install the same worker by hand on any Linux machine.

## Requirements
- Linux (Ubuntu 24.04 is what the engine was tested on) or WSL2. macOS should work; it has not been tested.
- Node 22+, Python 3.11+, Google Chrome (or set `CREATIVE_CHROME_PATH`), Tesseract with Italian (`tesseract-ocr tesseract-ocr-ita`, optional: on-screen text).
- About 2 GB of disk for the voice and listening models. **No graphics card is needed** for this engine.

## Install
```
git clone https://github.com/codepheonix/spagnol && cd spagnol
corepack enable && pnpm install --filter @sm/creative
python3 -m venv .venv && . .venv/bin/activate
pip install -r packages/creative/python/requirements.txt
mkdir -p ~/.cache/igerald-creative/kokoro && cd ~/.cache/igerald-creative/kokoro
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
```
## Run
iGerald → Workers → Create a token, then on the machine:
```
export IGERALD_URL=https://…  IGERALD_WORKER_TOKEN=igw_…
node packages/creative/src/worker.mjs
```
Ctrl+C finishes the current job and stops. Pause, resume, cancel, retry and remove are on the Workers page.

## What happens when it is off
Jobs wait. A job whose worker goes silent for 3 minutes returns to the queue (three attempts, then it is
marked failed). Scenes already filmed are kept in the work folder, so a restart does not film them again.
Everything else in iGerald, including scheduled posts, does not depend on any worker.

## Security
- The token is shown once; the database stores its SHA-256. Removing the worker stops it at once.
- It can only claim, report and upload for jobs of its own owner, and only while it holds the job.
- The only file it can download is one the owner marked as theirs or licensed.

## Writing with a model next to the worker (optional)
1. Start a model server that speaks the OpenAI chat format, for example Ollama (`http://127.0.0.1:11434/v1`),
   llama.cpp's `llama-server` or LM Studio.
2. Start the worker with `IGERALD_LLM_URL` set to that address. Only an address on the same machine as the worker is accepted.
3. In Settings → AI drafts choose "A model served by a worker" and type the model's name.

AI Video Studio then sends each script request to this worker. Briefs and scripts stay between iGerald and this
computer. Measured on the test machine (2 processor cores, no graphics card, 8 GB): Ministral 3 8B Instruct
(Apache-2.0, 4.7 GB file) writes one 30-second script in about 9 minutes. On that machine the text model
and the filming do not fit in memory together, so the test ran them one after the other; 16 GB or more avoids that.

## Campaigns and designs
The same worker writes a week's plan and every piece (kind `write`), and draws carousels, PDF carousels, graphics,
stories and thumbnails (kind `design`: each page is an HTML page photographed by Chrome as PNG, and printed to
PDF for a document carousel). A design whose text does not fit its page is refused and written again, not shrunk.

`IGERALD_WORKER_KINDS` limits what this worker takes, for example `IGERALD_WORKER_KINDS=write` on a machine
whose memory is full with the text model. Without it the worker takes everything it can do.

The worker offers to write only while the model server answers, so a week waits for the model instead of failing.
Short fields (labels, headings, buttons) carry their length limit in the grammar sent to the model server.
Limits of a few hundred characters are not sent: llama-cpp-python turns each into one nested rule per character
and cannot read the result.

Measured on the test machine for one weekly campaign of ten pieces: 46 answers, about four hours of writing,
most of it on versions the checks refused. See `docs/test-evidence/2026-12-22-update-004.md`.

## Settings
`IGERALD_WORKER_KINDS`, `IGERALD_LLM_URL`, `IGERALD_LLM_KEY` (only if your model server asks for one), `CREATIVE_MODEL_DIR`, `CREATIVE_WORK_DIR`, `CREATIVE_PYTHON`, `CREATIVE_CHROME_PATH`, `CREATIVE_WHISPER` (default `small`), `FFMPEG_PATH`.

## AI video models on a worker (not built)
The engine above does not use a video-generation model. Evaluated, not run (each needs a graphics card, which no test machine had):
- Wan 2.1 and 2.2 (through ComfyUI): code is Apache-2.0; needs a graphics card with 8 to 24 GB of memory depending on the variant.
- LTX-2.x weights are free for commercial use only below $10M yearly revenue, under Lightricks' own licence.
- ComfyUI is GPL-3: use it as a separate program over its local API, never copied into this code.
