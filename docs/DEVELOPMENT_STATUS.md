# Status Pengembangan

Tanggal verifikasi: 15 Juni 2026.

## Selesai

- Monorepo npm workspaces.
- Docker Compose PostgreSQL dan Redis.
- Prisma schema, migration awal, dan seed permission/Super Admin.
- Login, logout, profil, change password, forgot/reset password.
- Session revocation dan refresh token rotation.
- Registrasi institusi transaksional.
- Tenant Guard dan Permission Guard.
- Role default tenant dan permission awal.
- Endpoint platform untuk daftar, detail, aktivasi, penolakan, penangguhan tenant.
- Role dan permission platform fleksibel, assignment pengguna, serta proteksi
  agar administrator tidak menghapus role `SUPER_ADMIN` miliknya sendiri.
- Endpoint tenant untuk dashboard, profil, pengguna, role, permission, audit.
- Landing page, login, registrasi, forgot/reset password.
- Dashboard platform, daftar institusi, dashboard tenant, daftar pengguna.
- Pratinjau dashboard ADMIN_INSTITUSI, GURU_DOSEN, OPERATOR, dan PESERTA dari
  satu sesi Super Admin development.
- Akun demo tenant `edsis-demo` untuk login langsung sebagai ADMIN_INSTITUSI,
  GURU_DOSEN, OPERATOR, dan PESERTA.
- CRUD pengguna tenant melalui UI, termasuk pencarian, pagination, role, dan
  dialog konfirmasi penghapusan.
- Form profil institusi.
- Daftar role dan permission tenant.
- Audit log interaktif platform dan tenant.
- Filter audit berdasarkan pencarian, action, entity, actor, tenant, tanggal,
  urutan waktu, serta tampilan metadata perubahan.
- Filter dan sorting pada tabel institusi, pengguna tenant, pengguna platform,
  dan audit log.
- Pusat akun: edit profil, ganti password, sesi aktif, pencabutan sesi, dan
  riwayat login.
- Refresh access token otomatis dan penanganan session expired.
- Logout melalui sidebar.
- Swagger, health check, response envelope, validation, audit log dasar.
- Pengiriman reset password melalui SMTP untuk production dan transport console
  untuk development.
- BullMQ module dan worker email berbasis Redis untuk job reset password, dengan
  retry/backoff dan fallback pengiriman langsung jika antrean tidak tersedia.
- Integration/e2e test API dengan schema PostgreSQL terisolasi per run untuk
  health, login gagal, login berhasil, `auth/me`, dan refresh token.
- Playwright end-to-end otomatis untuk UI browser: validasi login, login
  Super Admin, dashboard platform, akses platform, dan forgot password generik.
- Observability dasar API: request id, structured request logging, readiness
  check PostgreSQL/Redis, dan endpoint metrics Prometheus.
- CI/CD GitHub Actions untuk lint, typecheck, unit test, API e2e, Playwright UI
  e2e, dan build.
- Deployment scaffold production: Dockerfile API/web, Docker Compose production,
  Nginx reverse proxy, migration/seed tool services, env template, dan panduan
  deployment.
- Modul Bank Soal dasar: schema dan migration soal/opsi jawaban, permission
  tenant, endpoint CRUD/publish/arsip, audit log, UI daftar/filter/form
  tambah-edit, dan validasi opsi jawaban.
- Modul CBT pengelolaan paket ujian: schema ujian dan relasi soal, permission,
  endpoint CRUD/publish/arsip, validasi jadwal dan soal published, UI
  daftar/filter/form, serta pemilihan soal dari Bank Soal.
- Sesi pengerjaan CBT peserta: daftar ujian tersedia, batas attempt, timer
  berbasis waktu server, urutan soal tetap/acak, autosave jawaban, submit manual
  dan otomatis, riwayat attempt, serta auto-grading soal objektif tanpa
  membocorkan kunci jawaban ke client.
- Modul Penilaian: antrean attempt esai, filter peserta/ujian/status, detail
  jawaban, poin dan umpan balik per esai, identitas penilai, audit log, serta
  finalisasi otomatis skor gabungan objektif-esai.
- Modul AI Generator: provider mock development dan OpenAI-compatible,
  riwayat generation, draf soal yang dapat ditinjau/edit/ditolak, impor aman
  ke Bank Soal sebagai `DRAFT`, permission per role, audit log, serta UI
  generator dan review.
- Unit test autentikasi, tenant guard, platform guard, permission guard, dan health.

## Sebagian

Tidak ada item parsial pada scope modul yang sudah diimplementasikan.

## Belum Dibuat

- Analitik pembelajaran lanjutan dan dashboard agregat lintas modul. Fitur ini
  berada di luar scope fondasi pada prompt awal.

## Kendala yang Ditemukan

- Port `3000` pada mesin development sedang digunakan aplikasi AutoClip.
  EDSIS berhasil dijalankan dan diuji melalui `http://localhost:3001`.
- Provider AI eksternal belum diuji karena development memakai `AI_MODE=mock`.
  Integrasi OpenAI-compatible sudah tersedia dan memerlukan API key/model
  provider yang dipilih.

## Verifikasi

- `npm run lint`: lulus.
- `npm run typecheck`: lulus.
- `npm run test`: 12 suite, 32 test lulus.
- `npm run test:e2e -w @edsis/api`: 1 suite, 4 test lulus.
- `npm run test:e2e:web`: Playwright Chromium, 3 test lulus.
- `npm run build`: NestJS dan Next.js 16.2.9 lulus.
- `docker compose --env-file .env.production -f docker-compose.prod.yml config`:
  lulus dengan env production sementara dari template.
- Migration `platform_user_roles`, `question_bank`, `cbt`, `cbt_attempts`,
  `grading`, `ai_generator`, dan seed: lulus pada PostgreSQL Docker lokal.
- Uji HTTP: login RBAC platform, filter platform/tenant, pratinjau role,
  perlindungan self-removal, forgot password, CRUD/arsip Bank Soal, serta
  create/publish/arsip CBT, alur start-answer-submit dengan skor `2/2`, serta
  generate-edit-import draf AI ke Bank Soal berstatus `DRAFT` lulus.
- Pemeriksaan browser lokal halaman `/tenant/ai-generator` di port `3001`
  lulus tanpa error hydration.
- Login API akun demo `admin.demo@edsis.local`, `guru.demo@edsis.local`,
  `operator.demo@edsis.local`, dan `peserta.demo@edsis.local` lulus dengan role
  tenant masing-masing.

## Tahap Berikutnya

Prioritas berikutnya adalah analitik pembelajaran, pengujian kualitas dengan
provider AI production yang dipilih, dan perluasan test e2e khusus alur modul
Bank Soal, CBT, Penilaian, serta AI Generator.
