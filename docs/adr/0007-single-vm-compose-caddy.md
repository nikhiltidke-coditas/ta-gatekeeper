# 0007 — Single VM with Docker Compose and Caddy
**Status:** accepted · **Date:** 2026-12-16
**Context:** One office, tens of visitors per day, SQLite storage (ADR 0002), and the tablet camera needs HTTPS. We want the cheapest deployment that is reproducible and easy to roll back.
**Decision:** One AWS EC2 VM (Terraform: encrypted volume, Elastic IP, SSM, IMDSv2) running Docker Compose: Caddy (automatic Let's Encrypt HTTPS, security headers) → nginx client image (SPA + `/api` proxy, SSE-safe) → Node server image with a `/data` volume. Images are built and pushed to GHCR by `release.yml` on `vX.Y.Z` tags and deployed by `infra/scripts/deploy.sh <tag>`; rollback = deploy the previous tag. Nightly online backups via `backup.sh`, optionally to S3.
**Alternatives considered:** ECS Fargate + ALB + EFS (more moving parts and cost; SQLite on EFS is fragile); Cloud Run (needs a managed DB first); Kubernetes (overkill for one service).
**Consequences:** Low cost and simple operations. Single point of failure: a VM loss means restoring from backup (RPO = last backup). Scaling out requires Postgres, object storage for photos and shared rate-limit/SSE state (PLAN.md).
