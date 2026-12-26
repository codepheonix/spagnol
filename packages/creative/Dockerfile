# The render worker as a container: films, narrates and analyses videos for the hosted app, around the clock.
# It connects OUT to the app with its own token; no port is opened and no personal computer is involved.
# Runs on any container host with 2 processors and 4 GB of memory. No graphics card is needed: 3D scenes are
# drawn by the processor.
#   docker build -f packages/creative/Dockerfile -t igerald-worker .
#   docker run -d --restart unless-stopped -e IGERALD_URL=https://… -e IGERALD_WORKER_TOKEN=igw_… igerald-worker
# A text model is optional (IGERALD_LLM_URL); with a cloud AI provider chosen in the app, this worker only renders.
ARG BASE=node:26.15.1-trixie-slim
FROM ${BASE}

RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-venv python3-pip chromium fonts-dejavu-core fontconfig ca-certificates curl tesseract-ocr tesseract-ocr-ita tini \
    && rm -rf /var/lib/apt/lists/*
ENV CREATIVE_CHROME_PATH=/usr/bin/chromium \
    CREATIVE_PYTHON=/opt/venv/bin/python \
    CREATIVE_MODEL_DIR=/opt/models \
    CREATIVE_WORK_DIR=/work \
    CREATIVE_WHISPER=small \
    HF_HOME=/opt/models/hf \
    NODE_ENV=production

WORKDIR /app
RUN npm install -g pnpm@10.28.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/creative/package.json packages/creative/package.json
RUN pnpm install --frozen-lockfile --filter @sm/creative --prod

COPY packages/creative/python/requirements.txt /tmp/requirements.txt
RUN python3 -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir -r /tmp/requirements.txt

# The voice (Kokoro, Apache-2.0), fetched once at build time and checked for size.
RUN mkdir -p /opt/models && cd /opt/models \
    && curl -fsSLO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx \
    && curl -fsSLO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin \
    && test "$(stat -c %s kokoro-v1.0.onnx)" -gt 100000000
# The word timing model (faster-whisper "small", MIT), so the running worker downloads nothing.
RUN /opt/venv/bin/python -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8')" && chmod -R a+rX /opt/models
ENV HF_HUB_OFFLINE=1

COPY packages/creative packages/creative
RUN useradd -m -u 1001 worker && mkdir -p /work && chown -R worker /work
USER worker
VOLUME /work
ENTRYPOINT ["tini", "--"]
CMD ["node", "packages/creative/src/worker.mjs"]
