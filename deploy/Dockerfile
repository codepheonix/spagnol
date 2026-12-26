# iGerald: one image for the site (web), the job runner (jobs) and database migrations.
# Built by GitHub Actions, never on the server (the build needs more memory than the server has to spare).
#   docker build -f deploy/Dockerfile --build-arg GIT_COMMIT=$(git rev-parse HEAD) -t igerald-app .
ARG BASE=node:26.15.1-bookworm-slim
FROM ${BASE} AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates tini && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.28.0
ENV NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1
WORKDIR /app

FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/integrations/package.json packages/integrations/
COPY packages/media/package.json packages/media/
COPY packages/security/package.json packages/security/
COPY packages/creative/package.json packages/creative/
COPY packages/db/prisma packages/db/prisma

FROM manifests AS build
RUN pnpm install --frozen-lockfile
COPY . .
ARG GIT_COMMIT=local
ENV GIT_COMMIT=${GIT_COMMIT} NODE_OPTIONS=--max-old-space-size=4096
RUN cd apps/web && pnpm exec prisma generate --schema ../../packages/db/prisma/schema.prisma && pnpm exec next build && rm -rf .next/cache .next/standalone

FROM manifests AS prod
RUN pnpm install --frozen-lockfile --prod --filter web... --filter worker...

FROM base AS run
ENV NODE_ENV=production
COPY --from=prod --chown=node:node /app /app
COPY --chown=node:node tsconfig.base.json ./
COPY --chown=node:node packages packages
COPY --chown=node:node apps/worker apps/worker
COPY --chown=node:node apps/web/next.config.ts apps/web/tsconfig.json apps/web/
COPY --from=build --chown=node:node /app/apps/web/.next apps/web/.next
RUN mkdir -p /data/media && chown -R node:node /data
ARG GIT_COMMIT=local
ENV GIT_COMMIT=${GIT_COMMIT}
LABEL org.opencontainers.image.revision=${GIT_COMMIT}
USER node
EXPOSE 3000
ENTRYPOINT ["tini", "--"]
CMD ["node", "/app/apps/web/node_modules/next/dist/bin/next", "start", "/app/apps/web", "-p", "3000", "-H", "0.0.0.0"]
