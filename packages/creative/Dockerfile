# The render worker as a container: films, narrates and analyses videos for the hosted app, around the clock.
# It connects OUT to the app with its own token; no port is opened and no personal computer is involved.
# Runs on any container host with 2 processors and 4 GB of memory. No graphics card is needed: 3D scenes are
# drawn by the processor.
#   docker build -f packages/creative/Dockerfile -t igerald-worker .
#   docker run -d --restart unless-stopped -e IGERALD_URL=https://… -e IGERALD_WORKER_TOKEN=igw_… igerald-worker
# A text model is optional (IGERALD_LLM_URL); with a cloud AI provider chosen in the app, this worker only renders.
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-venv python3-pip chromium fonts-dejavu-core fontconfig ca-certificates curl tesseract-ocr tesseract-ocr-ita \
    && rm -rf /var/lib/apt/lists/*
ENV CREATIVE_CHROME_PATH=/usr/bin/chromium \
    CREATIVE_PYTHON=/opt/venv/bin/python \
    CREATIVE_MODEL_DIR=/opt/models \
    CREATIVE_WORK_DIR=/work \
    NODE_ENV=production

WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/creative/package.json packages/creative/package.json
RUN pnpm install --frozen-lockfile --filter @sm/creative --prod

COPY packages/creative/python/requirements.txt /tmp/requirements.txt
RUN python3 -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir -r /tmp/requirements.txt

# The voice (Kokoro, Apache-2.0), fetched once at build time and checked for size.
RUN mkdir -p /opt/models && cd /opt/models \
    && curl -fsSLO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx \
    && curl -fsSLO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin \
    && test "$(stat -c %s kokoro-v1.0.onnx)" -gt 100000000

COPY packages/creative packages/creative
RUN useradd -m worker && mkdir -p /work && chown -R worker /work
USER worker
VOLUME /work
CMD ["node", "packages/creative/src/worker.mjs"]
