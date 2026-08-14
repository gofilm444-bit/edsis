"use client";

import { Alert, Badge, Button, LoadingState, Select } from "@edsis/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import {
  roleDescriptions,
  roleLabels,
  rolePreviewStorageKey
} from "@/lib/role-preview";

interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: string;
}

const previewRoles = [
  "ADMIN_INSTITUSI",
  "GURU_DOSEN",
  "OPERATOR",
  "PESERTA"
];

export function RolePreviewPanel() {
  const router = useRouter();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedSlug, setSelectedSlug] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<Tenant[]>("/platform/tenants?status=ACTIVE&limit=100")
      .then((response) => {
        if (!active) return;
        setTenants(response.data);
        setSelectedSlug(
          sessionStorage.getItem("edsis_tenant_slug") || response.data[0]?.slug || ""
        );
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Institusi aktif gagal dimuat"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openPreview = (role: string) => {
    if (!selectedSlug) return;
    sessionStorage.setItem("edsis_tenant_slug", selectedSlug);
    sessionStorage.setItem(rolePreviewStorageKey, role);
    router.push("/tenant");
  };

  return (
    <section className="preview-section">
      <div className="preview-heading">
        <div>
          <Badge>Development Tools</Badge>
          <h2>Pratinjau Semua Role</h2>
          <p>
            Lihat dashboard dan batas akses setiap role tanpa keluar dari akun
            Super Admin.
          </p>
        </div>
        <div className="preview-tenant-select field">
          <label htmlFor="preview-tenant">Institusi yang dipantau</label>
          <Select
            id="preview-tenant"
            value={selectedSlug}
            onChange={(event) => setSelectedSlug(event.target.value)}
            disabled={loading || tenants.length === 0}
          >
            {tenants.length === 0 ? (
              <option value="">Belum ada institusi aktif</option>
            ) : null}
            {tenants.map((tenant) => (
              <option key={tenant.id} value={tenant.slug}>
                {tenant.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {loading ? <LoadingState /> : (
        <div className="role-preview-grid">
          {previewRoles.map((role) => (
            <article className="role-preview-card" key={role}>
              <div className="role-preview-icon">{role.slice(0, 2)}</div>
              <h3>{roleLabels[role]}</h3>
              <p>{roleDescriptions[role]}</p>
              <Button
                className="button-secondary"
                disabled={!selectedSlug}
                onClick={() => openPreview(role)}
              >
                Lihat Dashboard
              </Button>
            </article>
          ))}
        </div>
      )}

      {!loading && tenants.length === 0 ? (
        <Alert>
          Aktifkan minimal satu institusi terlebih dahulu agar pratinjau role
          dapat digunakan.
        </Alert>
      ) : null}
    </section>
  );
}
