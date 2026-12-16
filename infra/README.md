# GateKeeper infrastructure

Production runs as **Docker Compose on one AWS EC2 VM**. **Caddy** provides automatic HTTPS, which is required because browsers only allow the webcam on secure origins. **Terraform** creates the VM, and images are published to **GHCR** by `.github/workflows/release.yml`.

```
                         Internet
                            │  :80 (ACME / redirect)   :443 (TLS, HTTP/2+3)
              ┌─────────────▼──────────────────────────────────────────────┐
              │ EC2 t3.small · Ubuntu 24.04 · Elastic IP · SG 80/443 (+22)  │
              │                                                             │
              │  ┌──────────────┐   ┌──────────────────────┐   ┌──────────┐ │
              │  │ caddy:2      │──▶│ client (nginx :8080) │──▶│ server   │ │
              │  │ TLS + HSTS,  │   │ SPA dist, gzip,      │/api│ Express │ │
              │  │ CSP, headers │   │ /api proxy, SSE-safe │   │ :4000    │ │
              │  └──────┬───────┘   └──────────────────────┘   └────┬─────┘ │
              │   caddy-data (certs)                    gatekeeper-data:/data│
              │                                         gatekeeper.db + uploads/
              │  cron 02:00 IST → scripts/backup.sh → /opt/gatekeeper/backups │
              │                                        (+ optional S3)       │
              └─────────────────────────────────────────────────────────────┘
   GitHub Actions (tag vX.Y.Z) ──build/push──▶ ghcr.io/nikhiltidke-coditas/ta-gatekeeper-{server,client}
                               └─ssh (production env approval)─▶ scripts/deploy.sh
```

| Path | What |
|---|---|
| `docker/server.Dockerfile` | `node:24-alpine`, `npm ci --omit=dev`, non-root `node` user, `VOLUME /data`, HEALTHCHECK on `/api/health` |
| `docker/client.Dockerfile` | Vite build, then `nginxinc/nginx-unprivileged` on **:8080** |
| `docker/nginx/default.conf.template` | SPA fallback, `/assets` cached for 1 year, `index.html` no-cache, `/api` proxy, `/api/events` without buffering (1h timeout), access log with query strings removed (JWT `?token=`) |
| `caddy/Caddyfile` | `{$DOMAIN}` → `client:8080`, HSTS, CSP, `Permissions-Policy: camera=(self)` |
| `docker-compose.yml` | production stack (GHCR images, `IMAGE_TAG`) |
| `docker-compose.local.yml` | override: build from source, http://localhost:8080, Caddy disabled |
| `.env.example` | every variable, with comments |
| `terraform/` | VM, security group, EIP, IAM role (SSM), cloud-init |
| `scripts/deploy.sh` | pull + `up -d` + wait for health; also used for rollback |
| `scripts/backup.sh` | consistent online SQLite backup + uploads in a tarball (optional S3 copy) |

## Run locally (no domain)

```bash
cp infra/.env.example infra/.env
# Set JWT_SECRET=$(openssl rand -hex 32) and ADMIN_PASSWORD, or SEED_DEMO=true for demo logins
docker compose -f infra/docker-compose.yml -f infra/docker-compose.local.yml up -d --build
curl http://localhost:8080/api/health        # {"ok":true,"version":"..."}
docker compose -f infra/docker-compose.yml -f infra/docker-compose.local.yml down -v
```
`localhost` counts as a secure context, so the webcam works without TLS.

## First-time setup

1. **Generate the CI deploy key:** `ssh-keygen -t ed25519 -f deploy_key -N ""`. The private half becomes the `DEPLOY_SSH_KEY` secret. The public half goes into `deploy_ssh_public_key`.
2. **Create the VM:**
   ```bash
   cd infra/terraform
   cp terraform.tfvars.example terraform.tfvars   # set domain, ssh_cidr, key_name, deploy_ssh_public_key
   terraform init && terraform plan -out tf.plan && terraform apply tf.plan
   ```
   For a team, first uncomment the S3/DynamoDB `backend` block in `versions.tf`.
3. **DNS:** create the A record from the `dns_record` output (`<domain> → public_ip`). Caddy can only issue the certificate after this record resolves.
4. **Configure secrets on the VM.** cloud-init has already installed Docker, created `/opt/gatekeeper` and written an `.env` with a generated `JWT_SECRET`. Open a shell with the `ssm_session_command` output (or SSH), then edit `/opt/gatekeeper/.env`: set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (at least 12 characters) and `ACME_EMAIL`. Keep `SEED_DEMO=false`.
5. **First deploy:** push a tag (see the next section), or run these from the repo root:
   ```bash
   tar -C infra -czf - docker-compose.yml caddy scripts | ssh deploy@<ip> 'tar -C /opt/gatekeeper -xzf -'
   ssh deploy@<ip> 'IMAGE_TAG=v1.0.0 /opt/gatekeeper/scripts/deploy.sh'
   ```
   If the GHCR packages are private, either make them public (Package settings → Change visibility) or set `GHCR_USER`/`GHCR_TOKEN` (a PAT with `read:packages`) for the manual run. CI passes its own short-lived token automatically.

## Routine deploys

```bash
git tag v1.2.3 && git push origin v1.2.3
```
`release.yml` builds both images for linux/amd64 with buildx, GHA cache, SBOM and provenance. It pushes `vX.Y.Z`, `sha-<7>` and `latest`. Once the `production` environment is approved, it syncs `docker-compose.yml`, `caddy/` and `scripts/` to the VM (`.env` is never overwritten), runs `deploy.sh` with `IMAGE_TAG=vX.Y.Z`, and smoke-tests `https://$DOMAIN/api/health`. Deploys are serialised by the `deploy-production` concurrency group. You can also start the workflow manually with `workflow_dispatch`; from a branch, the deploy tag is `sha-<7>`.

**SSH reachability:** GitHub-hosted runners use changing IP ranges. Pick one of these options:
- set `ssh_cidr = "0.0.0.0/0"`. This relies on key-only auth, which Ubuntu has by default with password login off.
- use a self-hosted runner inside the allowed CIDR.
- replace the SSH step with `aws ssm send-command` through GitHub OIDC.

## Rollback

Redeploy the previous tag. The images are immutable in GHCR.
```bash
ssh deploy@<ip> '/opt/gatekeeper/scripts/deploy.sh v1.2.2'
```
Another way is to re-run the earlier release workflow run. `deploy.sh` prints the previous tag on every deploy and records the running tag in `.env`. Schema changes are forward-only `CREATE … IF NOT EXISTS`. If a release changes data in an incompatible way, restore a backup taken before it (see below).

## Backups and restore

cloud-init installs `/etc/cron.d/gatekeeper-backup`, which runs nightly at 20:30 UTC (02:00 IST). The job calls `scripts/backup.sh`, which:
- takes a consistent snapshot with the SQLite online backup API inside the running server container, so the app does not stop, and runs `PRAGMA integrity_check` on it.
- copies `uploads/`.
- writes `/opt/gatekeeper/backups/gatekeeper-<UTC>.tar.gz` with mode 600.
- uploads to `s3://$BACKUP_BUCKET/gatekeeper/` when `BACKUP_BUCKET` is set. Set Terraform `backup_bucket_arn` to grant the instance role `s3:PutObject`.
- deletes local copies older than `BACKUP_RETENTION_DAYS`.

Restore:
```bash
cd /opt/gatekeeper
tar -xzf backups/gatekeeper-20260101T203000Z.tar.gz -C /tmp
docker compose stop server
docker compose run --rm --no-deps -v /tmp/gatekeeper-20260101T203000Z:/restore --entrypoint sh server -c \
  'rm -f /data/gatekeeper.db-wal /data/gatekeeper.db-shm && cp /restore/gatekeeper.db /data/gatekeeper.db && rm -rf /data/uploads && cp -r /restore/uploads /data/uploads'
docker compose up -d server
```
Test a restore periodically. The root EBS volume is encrypted, but it is not a backup.

## Secrets and configuration

| Where | Name | Purpose |
|---|---|---|
| GitHub secret (`production` env) | `DEPLOY_HOST` | VM Elastic IP or DNS name |
| GitHub secret | `DEPLOY_USER` | `deploy` (created by cloud-init, member of the docker group) |
| GitHub secret | `DEPLOY_SSH_KEY` | private ed25519 key matching `deploy_ssh_public_key` |
| GitHub secret (recommended) | `DEPLOY_KNOWN_HOSTS` | output of `ssh-keyscan <ip>`. Without it, the workflow trusts the host key on first use and logs a warning. |
| GitHub variable | `DOMAIN` | used for the environment URL and the smoke test |
| GitHub | `GITHUB_TOKEN` | automatic. Pushes to GHCR (`packages: write`) and pulls on the VM (`packages: read`, logged out after the pull). |
| VM `/opt/gatekeeper/.env` | `JWT_SECRET` | 32 characters or more (`openssl rand -hex 32`). Generated by cloud-init. |
| VM `.env` | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | first-run admin account (password of 12 characters or more) |
| VM `.env` | `DOMAIN`, `ACME_EMAIL`, `IMAGE_TAG`, `SEED_DEMO=false`, `CORS_ORIGIN` (unset), `LOGIN_RATE_LIMIT`, `BACKUP_*` | see `.env.example` |

Configure the GitHub `production` environment with required reviewers, and limit its deployment branches/tags to `v*.*.*`.

## Notes and limits
- **Client IP:** Caddy replaces any client-supplied `X-Forwarded-For`. nginx then trusts XFF only from private Docker ranges and forwards a single-entry XFF, so `TRUST_PROXY=1` on the API sees the real client IP, which login rate limiting needs.
- **Termination protection:** the instance has `disable_api_termination = true`. Turn it off before `terraform destroy`.
- **AMI and user data:** both are in `ignore_changes`, so a newer Ubuntu AMI never replaces the VM. OS patches come from `unattended-upgrades`.
- **Scaling:** single instance by design (SQLite, in-process SSE, scheduler). See `docs/architecture/system-design.md` → *Scaling path*.
