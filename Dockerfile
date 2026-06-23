# =============================================================================
# STAGE 1: dependencies
# =============================================================================
FROM node:22-slim AS deps

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11 --activate

COPY package.json pnpm-lock.yaml ./

# Remove pnpm block from package.json (v11 ignores onlyBuiltDependencies but still reads ignoredBuiltDependencies)
# Create pnpm-workspace.yaml via approve-builds (uses the 'allowBuilds' key, not 'onlyBuiltDependencies')
RUN node -e "const p=require('./package.json'); delete p.pnpm; require('fs').writeFileSync('package.json', JSON.stringify(p, null, 2))" && \
    echo "allowBuilds:" > pnpm-workspace.yaml && \
    echo "  '@prisma/engines': true" >> pnpm-workspace.yaml && \
    echo "  'esbuild': true" >> pnpm-workspace.yaml && \
    echo "  'prisma': true" >> pnpm-workspace.yaml && \
    echo "  'sharp': true" >> pnpm-workspace.yaml && \
    echo "  'unrs-resolver': true" >> pnpm-workspace.yaml && \
    pnpm install --frozen-lockfile

# =============================================================================
# STAGE 2: builder
# =============================================================================
FROM node:22-slim AS builder

ARG DATABASE_URL=postgresql://build:build@localhost:5432/build
ENV DATABASE_URL=$DATABASE_URL

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11 --activate

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY . .

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Remove pnpm field from package.json (v11 ignores onlyBuiltDependencies but still reads ignoredBuiltDependencies)
RUN node -e "const p=require('./package.json'); delete p.pnpm; require('fs').writeFileSync('package.json', JSON.stringify(p, null, 2))"

RUN pnpm prisma generate
RUN pnpm build

# =============================================================================
# STAGE 3: runtime
# =============================================================================
FROM node:22-slim AS runner

WORKDIR /app

# Install system deps for Playwright (Chromium browser automation)
RUN apt-get update && apt-get install -y \
    openssl \
    libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 \
    libcups2 libdrm2 libdbus-1-3 libxkbcommon0 \
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
    libgbm1 libpango-1.0-0 libcairo2 libasound2 \
    libatspi2.0-0 libwayland-client0 libwayland-cursor0 \
    libwayland-egl1 tini \
    && rm -rf /var/lib/apt/lists/*

# Enable pnpm (needed for prisma and tsx)
RUN corepack enable && corepack prepare pnpm@11 --activate

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# ── Prisma ──────────────────────────────────────────────────────────────────
COPY --from=builder /app/prisma ./prisma

# ── Next.js standalone server ───────────────────────────────────────────────
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# ── Worker sources (run via tsx) ────────────────────────────────────────────
COPY --from=builder /app/src/workers ./src/workers
COPY --from=builder /app/src/services ./src/services
COPY --from=builder /app/src/lib ./src/lib
COPY --from=builder /app/src/types ./src/types
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/package.json ./package.json

# ── Scraping engine (aliased by tsconfig paths) ─────────────────────────────
COPY --from=builder /app/packages ./packages

# ── Runtime deps (tsx, prisma, playwright, etc.) ────────────────────────────
COPY --from=builder /app/node_modules ./node_modules

RUN pnpm store prune \
    && find /app/node_modules -name "*.md" -type f -delete 2>/dev/null || true

COPY scripts/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/api/health', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

ENTRYPOINT ["tini", "--", "docker-entrypoint.sh"]
