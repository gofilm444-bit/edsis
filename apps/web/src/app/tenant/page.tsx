"use client";

import { Alert, Badge, LoadingState, PageHeader } from "@edsis/ui";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";

interface Dashboard {
  tenant: { name: string; slug: string; status: string };
  userCount: number;
  roles: string[];
  isRolePreview: boolean;
  activeModules: string[];
  upcomingModules: string[];
}

const labels: Record<string, string> = {
  BANK_SOAL: "Bank Soal",
  CBT: "CBT",
  PENILAIAN: "Penilaian",
  AI_GENERATOR: "AI Generator Soal"
};

export default function TenantDashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    apiRequest<Dashboard>("/tenant/dashboard")
      .then((response) => setData(response.data))
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Gagal memuat dashboard"));
  }, []);
  return (
    <AppShell area="tenant">
      <PageHeader title={data?.tenant.name ?? "Dashboard Institusi"} description="Ringkasan tenant aktif dan akses Anda." />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {!data ? <LoadingState /> : (
        <>
          <div className="card-grid">
            <article className="card"><span>Status institusi</span><div className="stat"><Badge>{data.tenant.status}</Badge></div><p>{data.tenant.slug}.edsis.id</p></article>
            <article className="card"><span>Pengguna aktif</span><div className="stat">{data.userCount}</div><p>Anggota aktif pada tenant ini.</p></article>
            <article className="card"><span>Role Anda</span><div className="stat" style={{ fontSize: "1.1rem" }}>{data.roles.join(", ")}</div><p>Permission dihitung dari role aktif.</p></article>
          </div>
          <h2 style={{ marginTop: 34 }}>Modul EDSIS</h2>
          <div className="module-grid">
            {data.activeModules.map((module) => (
              <article className="module-card module-card-active" key={module}>
                <Badge>Aktif</Badge>
                <h3>{labels[module]}</h3>
                <p>Modul sudah tersedia dan dapat dikelola dari menu tenant.</p>
              </article>
            ))}
            {data.upcomingModules.map((module) => (
              <article className="module-card" key={module}>
                <Badge>Segera Hadir</Badge>
                <h3>{labels[module]}</h3>
                <p>Modul belum diaktifkan pada tahap fondasi ini.</p>
              </article>
            ))}
          </div>
        </>
      )}
    </AppShell>
  );
}
