# Arsitektur EDSIS

## Bentuk Sistem

EDSIS memakai monorepo npm workspaces dan modular monolith:

- `apps/web`: antarmuka Next.js.
- `apps/api`: REST API NestJS.
- PostgreSQL: sumber data utama shared-schema.
- Redis: fondasi antrean BullMQ dan cache pada tahap berikutnya.

Backend dipisahkan berdasarkan kapabilitas: auth, public registration, platform,
tenant, authorization, audit, jobs, database, dan health. Controller menangani
HTTP, service menangani aturan bisnis, dan Prisma menjadi data access layer.

## Aliran Request Tenant

1. JWT strategy memvalidasi access token dan session aktif.
2. Tenant Guard membaca `X-Tenant-Slug` atau subdomain.
3. Guard memastikan tenant `ACTIVE`.
4. Guard mencari membership berdasarkan user JWT dan tenant hasil resolusi.
5. Permission Guard memeriksa permission hasil gabungan role membership.
6. Service hanya menerima `tenantId` dari context yang sudah tervalidasi.

## Keamanan

- Password di-hash dengan Argon2.
- Refresh token disimpan sebagai hash dan dirotasi.
- Refresh token web disimpan pada cookie HTTP-only.
- Rate limit diterapkan pada login dan reset password.
- Error login dibuat generik.
- Helmet, CORS terbatas, DTO whitelist, dan response envelope global aktif.
- Stack trace tidak dikirim pada response production.

## Pratinjau Role Development

Super Admin dapat mengirim `X-Preview-Role` bersama `X-Tenant-Slug`. Tenant Guard
hanya menerima header ini ketika aplikasi bukan production dan user memiliki
permission global `platform.tenants.view`. Role harus terdaftar pada tenant aktif;
permission context kemudian dibentuk dari role tersebut. Dengan demikian
pratinjau tetap menjalankan batas akses yang sama, bukan memberikan seluruh
permission tenant. Request selain GET/HEAD ditolak agar pemantauan role tidak
mengubah data.

## Otorisasi Platform

Platform Guard memuat assignment `platform_user_roles` pada setiap request dan
menggabungkan permission dari seluruh role global. Controller mendeklarasikan
permission yang dibutuhkan melalui `@RequirePermissions`. Navigasi frontend juga
ditentukan oleh keberadaan permission platform, bukan flag Super Admin.

## Background Job

BullMQ memakai Redis lokal dari `REDIS_HOST` dan `REDIS_PORT`. Modul `jobs`
menyediakan queue `email` dan worker untuk job `password-reset`. Request forgot
password tetap membuat token reset secara sinkron, lalu mengantrekan email
reset. Job email memakai retry 3 kali dengan exponential backoff. Jika enqueue
gagal, service melakukan fallback kirim langsung agar flow development tetap
berjalan.

## Pengujian

Unit test API memakai Jest. Integration/e2e API memakai Nest testing module dan
Supertest dengan schema PostgreSQL unik per run, misalnya
`edsis_e2e_<uuid>`, lalu schema tersebut dihapus setelah test selesai. E2E
memakai migration hasil `prisma db push` terhadap schema sementara sehingga
tidak menyentuh data development di schema `public`.

Playwright menjalankan e2e UI pada Chromium. Konfigurasi root memakai web server
API `http://localhost:4000/api/v1` dan frontend `http://localhost:3001`, dengan
`reuseExistingServer=true` agar dapat memakai server development yang sudah
berjalan.

## Observability

Setiap request API mendapat header `x-request-id`. Middleware observability
mencatat structured log JSON berisi request id, method, path, status code,
durasi, user-agent, dan IP. Endpoint `/api/v1/health` menjadi liveness check
ringan berbasis PostgreSQL, sedangkan `/api/v1/health/ready` mengecek PostgreSQL
dan Redis untuk readiness sebelum menerima trafik production.

Endpoint `/api/v1/metrics` mengembalikan format Prometheus dari `prom-client`,
termasuk default Node.js metrics dan metrik HTTP:

- `edsis_http_requests_total`
- `edsis_http_request_duration_seconds`

## Deployment

Production scaffold memakai Docker Compose dengan service PostgreSQL, Redis,
API, web, dan Nginx. Nginx menjadi reverse proxy untuk `/`, `/api/v1`, dan
`/docs`, meneruskan `X-Request-Id`, serta menulis access log JSON. Runtime image
API dipisahkan dari target build; migration dan seed dijalankan melalui service
profile `tools` agar Prisma CLI tidak perlu ikut di image runtime.

CI GitHub Actions menyediakan PostgreSQL dan Redis service container, membuat
file `.env` CI, menjalankan Prisma generate/migration/seed, lint, typecheck,
unit test, API e2e, Playwright UI e2e, dan build.

## Batas Tahap Ini

BullMQ email, observability dasar, dan scaffold deployment production sudah
aktif. Job bisnis di luar email belum disiapkan.
