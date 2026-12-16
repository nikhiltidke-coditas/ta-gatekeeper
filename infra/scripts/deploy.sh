#!/usr/bin/env bash
# Deploy (or roll back) GateKeeper on the VM.
#
#   IMAGE_TAG=v1.2.3 /opt/gatekeeper/scripts/deploy.sh
#   /opt/gatekeeper/scripts/deploy.sh v1.2.2          # rollback = deploy an older tag
#
# Expects /opt/gatekeeper/{docker-compose.yml,.env,caddy/Caddyfile}. Pulls the
# images, restarts changed containers, waits for /api/health, and records the
# deployed tag in .env so a reboot / plain `docker compose up -d` keeps it.
# GHCR auth: if GHCR_USER and GHCR_TOKEN are set (private packages), logs in first.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/gatekeeper}"
IMAGE_TAG="${1:-${IMAGE_TAG:-}}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"

log() { printf '[deploy %s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }
die() { log "ERROR: $*"; exit 1; }

[[ -n "$IMAGE_TAG" ]] || die "IMAGE_TAG not set (pass as env or first arg)"
[[ "$IMAGE_TAG" =~ ^[A-Za-z0-9_.-]{1,128}$ ]] || die "invalid IMAGE_TAG: $IMAGE_TAG"
cd "$APP_DIR"
[[ -f docker-compose.yml ]] || die "$APP_DIR/docker-compose.yml missing"
[[ -f .env ]] || die "$APP_DIR/.env missing (copy infra/.env.example)"

compose() { docker compose --env-file .env "$@"; }

logged_in=0
if [[ -n "${GHCR_USER:-}" && -n "${GHCR_TOKEN:-}" ]]; then
  log "logging in to ghcr.io as $GHCR_USER"
  printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin >/dev/null
  logged_in=1
fi

previous="$(grep -E '^IMAGE_TAG=' .env | tail -n1 | cut -d= -f2- || true)"
log "deploying $IMAGE_TAG (previous: ${previous:-none})"

export IMAGE_TAG
compose pull --quiet server client
# Short-lived CI tokens should not linger in ~/.docker/config.json.
if (( logged_in )); then docker logout ghcr.io >/dev/null || true; fi
compose up -d --remove-orphans

log "waiting up to ${HEALTH_TIMEOUT}s for server health"
deadline=$(( $(date +%s) + HEALTH_TIMEOUT ))
while :; do
  cid="$(compose ps -q server)"
  status="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" 2>/dev/null || echo missing)"
  if [[ "$status" == "healthy" ]]; then
    # End-to-end check through nginx (client container) as well.
    if compose exec -T client wget -q -O - http://127.0.0.1:8080/api/health 2>/dev/null | grep -q '"ok":true'; then
      break
    fi
  fi
  if (( $(date +%s) > deadline )); then
    compose ps
    compose logs --tail=50 server client || true
    die "not healthy after ${HEALTH_TIMEOUT}s (server: $status). Roll back with: $0 ${previous:-<previous-tag>}"
  fi
  sleep 3
done

# Persist the running tag.
if grep -qE '^IMAGE_TAG=' .env; then
  sed -i.bak -E "s/^IMAGE_TAG=.*/IMAGE_TAG=${IMAGE_TAG}/" .env && rm -f .env.bak
else
  printf '\nIMAGE_TAG=%s\n' "$IMAGE_TAG" >> .env
fi

compose ps
docker image prune -f --filter "until=168h" >/dev/null || true
log "deployed $IMAGE_TAG OK"
