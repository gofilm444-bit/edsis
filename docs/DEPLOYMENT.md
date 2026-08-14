# Deployment

## File Utama

- `deploy/docker/api.Dockerfile`: image production NestJS API.
- `deploy/docker/web.Dockerfile`: image production Next.js web.
- `deploy/nginx/nginx.conf`: reverse proxy untuk web, API, Swagger, request id,
  dan structured access log.
- `docker-compose.prod.yml`: stack production PostgreSQL, Redis, API, web, dan Nginx.
- `.env.production.example`: template konfigurasi production.
- `.github/workflows/ci.yml`: workflow CI GitHub Actions.

## Menyiapkan Environment

```powershell
Copy-Item .env.production.example .env.production
```

Isi secret production yang kuat:

- `POSTGRES_PASSWORD`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `COOKIE_SECRET`
- `SMTP_*`
- `APP_URL`
- `CORS_ORIGIN`

Jangan commit `.env.production`.

## Build dan Jalankan Production Stack

```powershell
docker compose --env-file .env.production -f docker-compose.prod.yml build
docker compose --env-file .env.production -f docker-compose.prod.yml up -d
```

Jalankan migration production setelah database sehat:

```powershell
docker compose --env-file .env.production -f docker-compose.prod.yml --profile tools run --rm migrate
```

Seed hanya untuk bootstrap awal dan harus memakai password yang sudah diganti:

```powershell
docker compose --env-file .env.production -f docker-compose.prod.yml --profile tools run --rm seed
```

## Endpoint Operasional

- Web: `http://localhost`
- API: `http://localhost/api/v1`
- Swagger: `http://localhost/docs`
- Readiness: `http://localhost/api/v1/health/ready`
- Metrics: `http://localhost/api/v1/metrics`

## CI

Workflow GitHub Actions menjalankan:

1. `npm ci`
2. `npm run db:generate`
3. `npm run lint`
4. `npm run typecheck`
5. `npm test -- --runInBand`
6. `npm run test:e2e -w @edsis/api`
7. `npm run test:e2e:web`
8. `npm run build`

CI menyediakan PostgreSQL dan Redis service container. Playwright report diupload
sebagai artifact bila e2e UI gagal.
