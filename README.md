# EDSIS

EDSIS (Edukasi Digital, Sistem Informasi, dan Solusi Pembelajaran) adalah fondasi
SaaS pendidikan multi-institusi. Tahap pertama mencakup autentikasi, tenant,
membership, role, permission, audit log, dashboard platform, dashboard tenant,
modul Bank Soal, pengelolaan paket ujian CBT, sesi pengerjaan peserta, dan
Penilaian esai, serta AI Generator untuk menyusun draf soal yang wajib ditinjau.

## Teknologi

- Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS 4
- React Hook Form dan Zod
- NestJS 11 REST API dan Swagger/OpenAPI
- PostgreSQL 17 dan Prisma ORM
- Redis 8 dan BullMQ untuk antrean background job
- npm workspaces dan Docker Compose
- Jest untuk unit test API

## Struktur

```text
apps/
  api/        NestJS, Prisma schema, migration, seed, unit tests
  web/        Next.js App Router
packages/
  config/     schema konfigurasi bersama
  types/      tipe response bersama
  ui/         komponen UI reusable
  validation/ schema validasi reusable
docs/         dokumentasi teknis
```

## Persyaratan

- Node.js 22 atau lebih baru
- npm 10 atau lebih baru
- Docker Desktop dengan Docker Compose

## Instalasi

```powershell
npm install
Copy-Item .env.example .env
docker compose up -d
npm run db:generate
npm run db:migrate -- --name init
npm run db:seed
```

Ubah seluruh secret development pada `.env` sebelum lingkungan dibagikan.
Jangan commit `.env`.

## Menjalankan Aplikasi

```powershell
npm run dev
```

- Web: http://localhost:3000
- API: http://localhost:4000/api/v1
- Swagger: http://localhost:4000/docs
- Health: http://localhost:4000/api/v1/health
- Readiness: http://localhost:4000/api/v1/health/ready
- Metrics: http://localhost:4000/api/v1/metrics

Menjalankan layanan secara terpisah:

```powershell
npm run dev:web
npm run dev:api
```

## Database

```powershell
npm run db:generate
npm run db:migrate -- --name nama_migration
npm run db:seed
```

Migration awal berada di `apps/api/prisma/migrations/20260615005210_init`.
Migration role platform berada di
`apps/api/prisma/migrations/20260615014420_platform_roles`.
Migration Bank Soal berada di
`apps/api/prisma/migrations/20260615034710_question_bank`.
Migration CBT berada di
`apps/api/prisma/migrations/20260615042310_cbt`.
Migration attempt CBT berada di
`apps/api/prisma/migrations/20260615071901_cbt_attempts`.
Migration Penilaian berada di
`apps/api/prisma/migrations/20260615072803_grading`.
Migration AI Generator berada di
`apps/api/prisma/migrations/20260615120000_ai_generator`.
Seed membuat permission default dan akun Super Admin bila
`SUPER_ADMIN_EMAIL` serta `SUPER_ADMIN_PASSWORD` tersedia.

## Email Reset Password

Development memakai `MAIL_MODE=console`, sehingga URL reset ditulis ke log API.
Untuk production, isi konfigurasi `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`,
`SMTP_USER`, `SMTP_PASSWORD`, dan `MAIL_FROM`, lalu gunakan `MAIL_MODE=smtp`.

Email reset password dikirim lewat BullMQ queue `email` dan worker NestJS.
Pastikan service Redis dari Docker Compose berjalan sebelum memakai fitur ini.

## AI Generator

Development memakai `AI_MODE=mock`, sehingga alur pembuatan dan peninjauan draf
dapat diuji tanpa API eksternal. Untuk provider OpenAI-compatible, atur:

```text
AI_MODE=openai-compatible
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=
AI_MODEL=
```

Hasil provider selalu disimpan sebagai draf. Soal baru masuk ke Bank Soal
setelah pengajar meninjau dan memilih aksi impor; status awalnya tetap `DRAFT`.

## Verifikasi

```powershell
npm run lint
npm run typecheck
npm run test
npm run test:e2e -w @edsis/api
npm run test:e2e:web
npm run build
```

E2E API membuat schema PostgreSQL sementara per run dan menghapusnya setelah
selesai. Secara default test memakai `DATABASE_URL` dari `.env`; gunakan
`E2E_DATABASE_URL` bila ingin memakai database PostgreSQL terpisah.

Playwright UI e2e memakai Chromium. Pada mesin baru, jalankan sekali:

```powershell
npx playwright install chromium
```

## Observability

- Semua response API membawa header `x-request-id`.
- API menulis structured request log JSON untuk route bisnis.
- `/api/v1/health` memeriksa liveness API dan PostgreSQL.
- `/api/v1/health/ready` memeriksa PostgreSQL dan Redis.
- `/api/v1/metrics` menyediakan metrics Prometheus.

## Deployment

Deployment production memakai Docker Compose, Nginx reverse proxy, dan workflow
CI GitHub Actions. Lihat [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

## Akun Super Admin Development

Credential diambil dari:

```text
SUPER_ADMIN_EMAIL=
SUPER_ADMIN_PASSWORD=
```

Tidak ada password production di source code atau dokumentasi.

## Akun Demo Tenant Development

Seed juga menyiapkan tenant aktif `edsis-demo` untuk mencoba dashboard role
tenant tanpa membuat data manual. Password demo diambil dari
`DEMO_USER_PASSWORD`; jika kosong, seed memakai `SUPER_ADMIN_PASSWORD`.

Dengan `.env` development saat ini, akun demo dapat dicoba dengan password yang
sama seperti Super Admin development:

```text
admin.demo@edsis.local     ADMIN_INSTITUSI
guru.demo@edsis.local      GURU_DOSEN
operator.demo@edsis.local  OPERATOR
peserta.demo@edsis.local   PESERTA
```

## Alur Dasar

1. Buka `/register` dan daftarkan institusi.
2. Login sebagai Super Admin.
3. Buka `/platform/tenants` lalu aktifkan institusi.
4. Login sebagai administrator institusi.
5. Frontend memilih tenant aktif dan mengirim `X-Tenant-Slug`.
6. Buka `/tenant` dan `/tenant/users`.

Halaman tenant saat ini menyediakan profil institusi, CRUD pengguna, Bank Soal,
pengelolaan paket CBT, pengerjaan ujian peserta dengan autosave dan timer, role
dan permission, koreksi esai dan finalisasi nilai, AI Generator beserta alur
review/impor, audit log, profil akun, daftar sesi, serta riwayat login.

Halaman `/platform/access` mengelola assignment role platform berbasis permission.

### Pratinjau Role Development

Super Admin dapat membuka Dashboard Platform lalu menggunakan bagian
**Pratinjau Semua Role** untuk melihat tampilan:

- Administrator Institusi
- Guru / Dosen
- Operator
- Peserta

Pilih institusi aktif kemudian klik **Lihat Dashboard**. Tidak diperlukan login
ulang. Backend tetap menerapkan permission role yang dipilih. Mode ini hanya
tersedia pada development dan ditolak saat `NODE_ENV=production`.

## Permasalahan Umum

- API gagal start: periksa seluruh nilai wajib di `.env`.
- Database gagal terhubung: jalankan `docker compose ps` dan pastikan port 5432 bebas.
- Prisma Client belum ada: jalankan `npm run db:generate`.
- Tenant menerima 403: pastikan status tenant `ACTIVE`, membership aktif, dan header
  `X-Tenant-Slug` sesuai.
- Login tenant berhenti setelah berhasil: institusi mungkin masih `PENDING`.

Dokumentasi lanjutan tersedia di folder [docs](./docs).
