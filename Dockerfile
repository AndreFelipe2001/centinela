# syntax=docker/dockerfile:1.7

FROM node:20-bookworm-slim AS base

ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    NEXT_TELEMETRY_DISABLED=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    openssl \
    && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@10.17.1 --activate

WORKDIR /app

FROM base AS deps

COPY package.json pnpm-lock.yaml ./

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm fetch --frozen-lockfile

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile

FROM base AS builder

ARG DATABASE_URL=postgresql://build:build@localhost:5432/build
ENV DATABASE_URL=${DATABASE_URL} \
    PRISMA_CLI_BINARY_TARGETS=debian-openssl-3.0.x \
    NODE_ENV=production

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN pnpm prisma generate
RUN pnpm build

FROM base AS runner

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    SCRAPING_OUTPUT_ROOT=/app/artifacts \
    CRAWLEE_STORAGE_DIR=/app/artifacts/scraping-storage \
    TASK_SCHEDULER_TIMEZONE=America/Bogota \
    PRISMA_CLI_BINARY_TARGETS=debian-openssl-3.0.x \
    ENABLE_XVFB=0 \
    ENABLE_VNC=0 \
    ENABLE_NOVNC=0 \
    DISPLAY=:99 \
    XVFB_WHD=1600x900x24 \
    VNC_PORT=5900 \
    NOVNC_PORT=6080 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    fluxbox \
    tini \
    websockify \
    x11vnc \
    xvfb \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

RUN pnpm exec playwright install --with-deps chromium

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/tsconfig.scraping-engine.json ./tsconfig.scraping-engine.json
COPY --from=builder /app/src ./src
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/scripts/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN mkdir -p /app/artifacts /app/artifacts/scraping-storage /ms-playwright \
    && chown -R node:node /app /ms-playwright /usr/local/bin/docker-entrypoint.sh \
    && chmod +x /usr/local/bin/docker-entrypoint.sh

USER node

EXPOSE 3000
EXPOSE 5900
EXPOSE 6080

ENTRYPOINT ["tini", "--", "docker-entrypoint.sh"]
CMD ["web"]
