# syntax=docker/dockerfile:1.7
# GateKeeper API server. Build context: repo root.
#   docker build -f infra/docker/server.Dockerfile -t gatekeeper-server .
# Node >= 22.13 is required for the built-in node:sqlite module.

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:${NODE_VERSION}-alpine AS runtime
# Patch base-image OS packages; tzdata so TZ (set in compose) gives the office's local "today".
# npm/npx/corepack are build-time tools only: removing them drops their CVEs from the runtime image.
RUN apk upgrade --no-cache && apk add --no-cache tzdata \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
ARG APP_VERSION=dev
LABEL org.opencontainers.image.title="ta-gatekeeper-server" \
      org.opencontainers.image.description="GateKeeper API (Express 5 + node:sqlite)" \
      org.opencontainers.image.source="https://github.com/nikhiltidke-coditas/ta-gatekeeper" \
      org.opencontainers.image.version="${APP_VERSION}"

ENV NODE_ENV=production \
    PORT=4000 \
    DATA_DIR=/data \
    TRUST_PROXY=1 \
    SEED_DEMO=false \
    APP_VERSION=${APP_VERSION}

WORKDIR /app
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node server/package.json ./package.json
COPY --chown=node:node server/src ./src

# Data dir (SQLite DB + uploads) is owned by the non-root `node` user (uid 1000).
RUN mkdir -p /data/uploads && chown -R node:node /data
VOLUME ["/data"]

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/health').then(r=>r.ok?r.json():Promise.reject(r.status)).then(b=>process.exit(b.ok?0:1)).catch(()=>process.exit(1))"

# Node is PID 1; tini-less is fine because node handles SIGTERM via the default
# handler (exit). Use `init: true` in compose for proper zombie reaping.
CMD ["node", "--disable-warning=ExperimentalWarning", "src/index.js"]
