#!/usr/bin/env bash
# Online backup of GateKeeper data (SQLite DB + uploaded photos).
#
#   /opt/gatekeeper/scripts/backup.sh            # run on the VM (cron: see infra/README.md)
#
# Uses SQLite's online backup API via node:sqlite inside the running server
# container, so the snapshot is consistent even while the app writes (WAL).
# Produces $BACKUP_DIR/gatekeeper-YYYYmmddTHHMMSSZ.tar.gz containing
# gatekeeper.db and uploads/. If BACKUP_BUCKET is set, copies it to
# s3://$BACKUP_BUCKET/gatekeeper/ (requires the aws CLI on the host).
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/gatekeeper}"
cd "$APP_DIR"
# Pick up BACKUP_* settings from .env without exporting secrets to children.
if [[ -f .env ]]; then
  for k in BACKUP_BUCKET BACKUP_DIR BACKUP_RETENTION_DAYS; do
    v="$(grep -E "^${k}=" .env | tail -n1 | cut -d= -f2- || true)"
    [[ -z "${!k:-}" && -n "$v" ]] && printf -v "$k" '%s' "$v"
  done
fi
BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
BACKUP_BUCKET="${BACKUP_BUCKET:-}"

ts="$(date -u +%Y%m%dT%H%M%SZ)"
name="gatekeeper-$ts"
log() { printf '[backup %s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }

compose() { docker compose --env-file .env "$@"; }
cid="$(compose ps -q server)"
[[ -n "$cid" ]] || { log "server container not running"; exit 1; }

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
work="$(mktemp -d)"
trap 'rm -rf "$work"; docker exec "$cid" rm -rf "/data/.backup-$ts" >/dev/null 2>&1 || true' EXIT

log "snapshotting database"
# /data is writable by the app user; stage the snapshot there, then copy out.
docker exec "$cid" node --disable-warning=ExperimentalWarning -e "
  const { DatabaseSync, backup } = require('node:sqlite');
  const fs = require('node:fs');
  const dir = '/data/.backup-$ts';
  fs.mkdirSync(dir, { recursive: true });
  const src = new DatabaseSync('/data/gatekeeper.db', { readOnly: true });
  backup(src, dir + '/gatekeeper.db').then((pages) => {
    src.close();
    const chk = new DatabaseSync(dir + '/gatekeeper.db', { readOnly: true });
    const r = chk.prepare('PRAGMA integrity_check').get();
    chk.close();
    if (Object.values(r)[0] !== 'ok') { console.error('integrity_check failed', r); process.exit(2); }
    console.log('backed up ' + pages + ' pages');
  }).catch((e) => { console.error(e); process.exit(1); });
"

mkdir -p "$work/$name"
docker cp "$cid:/data/.backup-$ts/gatekeeper.db" "$work/$name/gatekeeper.db"
log "copying uploads"
docker cp "$cid:/data/uploads" "$work/$name/uploads" 2>/dev/null || mkdir -p "$work/$name/uploads"

tarball="$BACKUP_DIR/$name.tar.gz"
tar -C "$work" -czf "$tarball" "$name"
chmod 600 "$tarball"
log "wrote $tarball ($(du -h "$tarball" | cut -f1))"

if [[ -n "$BACKUP_BUCKET" ]]; then
  log "uploading to s3://$BACKUP_BUCKET/gatekeeper/"
  aws s3 cp --only-show-errors --sse AES256 "$tarball" "s3://$BACKUP_BUCKET/gatekeeper/$name.tar.gz"
fi

find "$BACKUP_DIR" -name 'gatekeeper-*.tar.gz' -type f -mtime +"$BACKUP_RETENTION_DAYS" -delete
log "done"
