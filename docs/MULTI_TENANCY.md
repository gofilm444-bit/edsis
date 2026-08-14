# Multi-Tenancy

EDSIS menggunakan satu database dan shared schema. Semua data institusi harus
diakses melalui tenant context tervalidasi.

## Resolusi Tenant

- Development: header `X-Tenant-Slug`.
- Production: label subdomain pertama.

Tenant Guard memastikan tenant ditemukan, berstatus `ACTIVE`, user mempunyai
membership pada tenant tersebut, dan membership berstatus `ACTIVE`.

Frontend tidak berwenang menentukan `tenantId`. Slug dari request hanya dipakai
untuk resolusi; ID final selalu diambil backend dan dibandingkan dengan membership.

Tenant `PENDING`, `SUSPENDED`, dan `REJECTED` tidak dapat memakai endpoint tenant.
Super Admin memakai endpoint `/platform/*` yang terpisah.
