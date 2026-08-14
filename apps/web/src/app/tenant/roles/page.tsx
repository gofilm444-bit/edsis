"use client";

import { Alert, Badge, EmptyState, LoadingState, PageHeader } from "@edsis/ui";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";

interface Role {
  id: string;
  code: string;
  name: string;
  description: string | null;
  permissions: {
    permission: { id: string; code: string; description: string | null };
  }[];
}

export default function TenantRolesPage() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<Role[]>("/tenant/roles")
      .then((response) => {
        if (active) setRoles(response.data);
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error ? loadError.message : "Role gagal dimuat"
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

  return (
    <AppShell area="tenant">
      <PageHeader
        title="Role & Permission"
        description="Permission efektif yang dimiliki setiap role institusi."
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {loading ? (
        <LoadingState />
      ) : roles.length === 0 ? (
        <EmptyState
          title="Belum ada role"
          description="Role sistem dibuat saat institusi didaftarkan."
        />
      ) : (
        <div className="role-list">
          {roles.map((role) => (
            <article className="role-row" key={role.id}>
              <Badge>{role.code}</Badge>
              <h3>{role.name}</h3>
              <p>{role.description || "Role sistem EDSIS."}</p>
              <div className="permission-list">
                {role.permissions.map(({ permission }) => (
                  <span className="permission-chip" key={permission.id}>
                    {permission.code}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
