# WasteLens 0.1 Production Readiness

## Environment

Copy `.env.example` to a deployment-only `.env` file. Never commit `.env`.

Required production settings:

- `ENVIRONMENT=production`
- `DEBUG=False`
- A long random `SECRET_KEY` generated outside the repository
- Production-only `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`
- Exact production frontend origins in `CORS_ORIGINS`
- Exact reverse-proxy hostnames in `ALLOWED_HOSTS`
- `UPLOAD_DIR` on persistent protected storage
- `REDIS_URL` for distributed rate limiting
- `TRUSTED_PROXY_IPS` containing only your reverse-proxy IPs
- `ENABLE_API_DOCS=False`

Development uses a higher registration limit to support local testing. The
production registration limit remains `RATE_LIMIT_REGISTER` and must not be
replaced by the development setting.

Do not use the development root MySQL account in production. Use a database user
with only the permissions required by the application and migration operator.

## Container preparation

The repository includes deployment templates only; no container is started by
development tasks.

- `backend/Dockerfile` builds the FastAPI/YOLO service.
- `frontend/Dockerfile` builds the Vite SPA and serves it with Nginx.
- `deploy/docker-compose.production.example.yml` describes backend, frontend,
  Redis, persistent uploads, and Redis persistence.
- `deploy/nginx.conf` serves the SPA and proxies `/api`, `/health`, and `/uploads`
  to the backend.

Copy the compose example to a deployment-controlled location, inject secrets via
the platform secret manager, and terminate HTTPS at a trusted load balancer or
reverse proxy. Do not commit a real `.env.production` file.

## Redis and rate limiting

Set `REDIS_URL` in production. The API uses Redis counters for login, registration,
analysis, and report creation. `TRUSTED_PROXY_IPS` must contain only the actual
reverse-proxy addresses. Without Redis, production returns a service-unavailable
response for rate-limited operations rather than using an unsafe per-process
limiter.

## Administrator provisioning

Set credentials temporarily in the deployment shell or secret manager, then run
the explicit provisioning script once against the intended database:

```powershell
$env:ADMIN_USERNAME = "first-admin"
$env:ADMIN_EMAIL = "admin@example.org"
$env:ADMIN_PASSWORD = (Read-Host "Admin password" -AsSecureString | ConvertFrom-SecureString -AsPlainText)
python backend/scripts/provision_admin.py
Remove-Item Env:ADMIN_USERNAME,Env:ADMIN_EMAIL,Env:ADMIN_PASSWORD
```

The script creates or promotes only a user. It does not seed reports or synthetic
analytics data. Public registration always creates `citizen` accounts.

## Migrations

Review migration SQL in staging first:

```powershell
alembic -c backend/alembic.ini upgrade head --sql > migration-review.sql
```

Apply migrations only after a verified database backup and staging test:

```powershell
alembic -c backend/alembic.ini upgrade head
```

Current migration `0002_token_revocations` creates the server-side JWT revocation
store. Rollback is:

```powershell
alembic -c backend/alembic.ini downgrade 0001_initial_schema
```

Do not run migration commands against `wastelens_db`.

## Backup and recovery

Before deployment or migration:

1. Take a consistent MySQL backup of the production database.
2. Verify the backup can be listed and restored in a staging database.
3. Preserve uploaded images separately from the database backup.
4. Record the current Alembic revision.

Recovery requires restoring the database backup, restoring the upload directory,
and rolling the application back to the matching release.

Example backup command to run from a protected operator host (not from the app
container and never against an unapproved database):

```powershell
mysqldump --single-transaction --routines --triggers `
  -h $env:DB_HOST -P $env:DB_PORT -u $env:DB_USER -p `
  $env:DB_NAME > wastelens-backup-YYYYMMDD.sql
```

Verify the dump in a separate staging database before any migration.

## Deployment rollback

1. Stop traffic or place the reverse proxy in maintenance mode.
2. Roll back the application artifact/container to the previous release.
3. Only downgrade migrations if the previous release is incompatible with the
   current schema and the migration rollback has been tested in staging.
4. Verify `/health`, login, report ownership, admin authorization, and uploads.

## Health and monitoring

`GET /health` is a liveness endpoint. It does not prove database or Redis
availability. Production monitoring should separately probe authenticated API
operations and Redis connectivity through infrastructure telemetry. Avoid logging
request bodies, passwords, bearer tokens, or database URLs.

## Known production risks

- JWT logout revokes the current token. Schedule the standalone cleanup job:

  ```powershell
  python backend/scripts/cleanup_token_revocations.py
  ```

  It deletes only rows whose `expires_at` is in the past. Schedule it with
  Windows Task Scheduler, cron, or your container scheduler.
- Configure Redis-backed rate limiting before public exposure. Without `REDIS_URL`,
  development uses a process-local fallback; production returns 503 rather than
  falsely claiming distributed protection.
- Plotly remains a large deferred chunk; it is no longer part of the initial load.
- `/docs` and `/redoc` should be restricted or disabled at the reverse proxy in
  production if public API documentation is not required.