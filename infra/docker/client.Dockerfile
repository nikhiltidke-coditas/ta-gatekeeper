# syntax=docker/dockerfile:1.7
# GateKeeper web client: Vite build served by unprivileged nginx (port 8080),
# which also reverse-proxies /api to the server container.
# Build context: repo root.
#   docker build -f infra/docker/client.Dockerfile -t gatekeeper-client .

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
COPY client/package.json client/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund
COPY client/ ./
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
# Patch base-image OS packages (nginx, openssl, musl, …) to their fixed versions.
USER root
RUN apk upgrade --no-cache
ARG APP_VERSION=dev
LABEL org.opencontainers.image.title="ta-gatekeeper-client" \
      org.opencontainers.image.description="GateKeeper web UI (React/Vite on nginx)" \
      org.opencontainers.image.source="https://github.com/nikhiltidke-coditas/ta-gatekeeper" \
      org.opencontainers.image.version="${APP_VERSION}"

# API upstream; override with -e API_UPSTREAM=... (nginx envsubst templates).
ENV API_UPSTREAM=http://server:4000 \
    NGINX_ENVSUBST_FILTER=^API_UPSTREAM$

COPY --chown=nginx:nginx infra/docker/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build --chown=nginx:nginx /app/dist /usr/share/nginx/html

# The base image already runs as nginx (uid 101); stated explicitly so scanners (Trivy DS-0002) can see it.
USER 101

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
