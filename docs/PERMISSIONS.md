# Role dan Permission

Otorisasi endpoint tenant menggunakan:

```ts
@RequirePermissions("tenant.users.view")
```

Permission Guard membaca permission yang terhubung ke seluruh role membership
aktif. Controller tidak mengandalkan nama role.

## Role Tenant Default

- `ADMIN_INSTITUSI`
- `GURU_DOSEN`
- `OPERATOR`
- `PESERTA`

Keempat role dibuat saat tenant didaftarkan. Administrator memperoleh seluruh
permission tenant. Role lain memperoleh subset minimum yang aman.

## Permission Bank Soal

- `tenant.questions.view`
- `tenant.questions.create`
- `tenant.questions.update`
- `tenant.questions.delete`
- `tenant.questions.publish`

Seed memberikan seluruh permission tenant ke `ADMIN_INSTITUSI`. Untuk tenant
yang sudah ada, seed juga menambahkan permission Bank Soal ke `GURU_DOSEN` dan
`OPERATOR` kecuali arsip/hapus.

## Permission CBT

- `tenant.cbt.view`
- `tenant.cbt.create`
- `tenant.cbt.update`
- `tenant.cbt.delete`
- `tenant.cbt.publish`
- `tenant.cbt.take`
- `tenant.cbt.result`

`ADMIN_INSTITUSI` memperoleh seluruh permission CBT. `GURU_DOSEN` dan
`OPERATOR` memperoleh akses lihat, buat, ubah, publish, dan pengerjaan tanpa
arsip/hapus. `PESERTA` memperoleh `tenant.cbt.take` dan `tenant.cbt.result`.

## Permission Penilaian

- `tenant.grading.view`
- `tenant.grading.manage`

`ADMIN_INSTITUSI` dan `GURU_DOSEN` dapat melihat serta mengoreksi jawaban esai.
`OPERATOR` hanya dapat melihat antrean penilaian.

## Permission AI Generator

- `tenant.ai.view`
- `tenant.ai.generate`
- `tenant.ai.review`
- `tenant.ai.import`

`ADMIN_INSTITUSI` dan `GURU_DOSEN` memperoleh seluruh permission AI Generator.
`OPERATOR` hanya dapat melihat riwayat dan hasil draf. Semua aksi mutasi tetap
diperiksa backend dan dinonaktifkan saat Super Admin memakai mode pratinjau role.

Permission platform dan tenant disiapkan oleh seed. Pada tahap ini akun platform
terhubung ke role global melalui `platform_user_roles`. Platform Guard memuat
seluruh permission dari role global dan memeriksa `@RequirePermissions`, sehingga
otorisasi tidak bergantung pada flag atau nama role. Flag `isSuperAdmin` hanya
dipertahankan sebagai kompatibilitas response dan JWT lama.

## Role Platform

- Role platform adalah record `roles` dengan `tenantId=null`.
- Seed membuat role `SUPER_ADMIN` dan memberinya seluruh permission platform.
- Assignment role dikelola dari halaman `/platform/access`.
- Pengguna tidak dapat menghapus role `SUPER_ADMIN` miliknya sendiri.
