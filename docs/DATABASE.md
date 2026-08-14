# Database

Database memakai PostgreSQL shared schema dengan UUID sebagai primary key.

## Model Utama

- `users`
- `user_sessions`
- `password_reset_tokens`
- `login_histories`
- `tenants`
- `tenant_domains`
- `tenant_settings`
- `tenant_memberships`
- `roles`
- `permissions`
- `role_permissions`
- `membership_roles`
- `platform_user_roles`
- `audit_logs`
- `question_bank_items`
- `question_options`
- `cbt_exams`
- `cbt_exam_questions`
- `cbt_attempts`
- `cbt_attempt_answers`
- `ai_question_generations`
- `ai_generated_questions`

User tidak menyimpan satu `tenantId` permanen. Relasi user ke banyak institusi
ditangani oleh `tenant_memberships`.

Bank Soal menyimpan soal per tenant di `question_bank_items`. Opsi jawaban
tersimpan di `question_options` dan ikut terhapus saat soal induknya dihapus.
Penghapusan dari aplikasi memakai soft delete pada kolom `deletedAt`.

Paket ujian CBT tersimpan di `cbt_exams`. Relasi soal ujian disimpan pada
`cbt_exam_questions`, dengan constraint unik untuk pasangan ujian-soal. Soal
yang dipakai CBT harus berasal dari tenant yang sama dan berstatus publikasi.

Pengerjaan peserta disimpan di `cbt_attempts`, sedangkan jawaban per soal ada di
`cbt_attempt_answers`. Attempt menyimpan batas waktu server, nomor percobaan,
status submit, skor objektif, skor maksimum, dan penanda koreksi manual.
Jawaban juga menyimpan poin manual, umpan balik, penilai, dan waktu koreksi.

Permintaan AI Generator disimpan di `ai_question_generations`, termasuk provider,
model, parameter materi, status, dan pengguna peminta. Setiap hasil disimpan di
`ai_generated_questions` sebagai draf yang dapat diedit, ditolak, atau diimpor.
Relasi ke `question_bank_items` baru dibuat setelah aksi impor, dan soal hasil
impor selalu dimulai dengan status `DRAFT`.

## Constraint dan Index

Email user dan slug tenant unik. Membership unik untuk pasangan tenant-user.
Refresh token hash unik. Index tersedia pada status tenant, user-session,
membership, serta audit berdasarkan tenant, actor, action, dan waktu.

## Migration

Migration awal:

```text
apps/api/prisma/migrations/20260615005210_init/migration.sql
```

Migration role platform:

```text
apps/api/prisma/migrations/20260615014420_platform_roles/migration.sql
```

Migration Bank Soal:

```text
apps/api/prisma/migrations/20260615034710_question_bank/migration.sql
```

Migration CBT:

```text
apps/api/prisma/migrations/20260615042310_cbt/migration.sql
```

Migration attempt CBT:

```text
apps/api/prisma/migrations/20260615071901_cbt_attempts/migration.sql
```

Migration Penilaian:

```text
apps/api/prisma/migrations/20260615072803_grading/migration.sql
```

Migration AI Generator:

```text
apps/api/prisma/migrations/20260615120000_ai_generator/migration.sql
```

Seluruh migration di atas, termasuk AI Generator, telah diterapkan ke
PostgreSQL Docker lokal pada 15 Juni 2026.
