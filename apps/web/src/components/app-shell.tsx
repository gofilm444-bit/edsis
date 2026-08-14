"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { apiRequest } from "@/lib/api";
import { roleLabels, rolePreviewStorageKey } from "@/lib/role-preview";

const subscribeToPreviewRole = () => () => undefined;
const getPreviewRole = () => sessionStorage.getItem(rolePreviewStorageKey);
const getServerPreviewRole = () => null;
const getAccountArea = () =>
  sessionStorage.getItem("edsis_has_platform_access") === "true" &&
  !sessionStorage.getItem(rolePreviewStorageKey)
    ? "platform"
    : "tenant";
const getServerAccountArea = () => "tenant";
const getTenantRole = () => {
  try {
    const roles = JSON.parse(
      sessionStorage.getItem("edsis_tenant_roles") ?? "[]"
    ) as string[];
    return ["ADMIN_INSTITUSI", "GURU_DOSEN", "OPERATOR", "PESERTA"].find(
      (role) => roles.includes(role)
    ) ?? null;
  } catch {
    return null;
  }
};
const getServerTenantRole = () => null;

export function AppShell({
  area,
  children
}: {
  area: "platform" | "tenant" | "account";
  children: React.ReactNode;
}) {
  const previewRole = useSyncExternalStore(
    subscribeToPreviewRole,
    getPreviewRole,
    getServerPreviewRole
  );
  const accountArea = useSyncExternalStore(
    subscribeToPreviewRole,
    getAccountArea,
    getServerAccountArea
  );
  const tenantRole = useSyncExternalStore(
    subscribeToPreviewRole,
    getTenantRole,
    getServerTenantRole
  );
  const resolvedArea = area === "account" ? accountArea : area;

  const tenantLinksByRole: Record<string, Array<[string, string]>> = {
    ADMIN_INSTITUSI: [
      ["/tenant", "Dashboard"],
      ["/tenant/profile", "Profil Institusi"],
      ["/tenant/users", "Pengguna"],
      ["/tenant/question-bank", "Bank Soal"],
      ["/tenant/ai-generator", "AI Generator"],
      ["/tenant/cbt", "CBT"],
      ["/tenant/grading", "Penilaian"],
      ["/tenant/roles", "Role & Permission"],
      ["/tenant/audit-logs", "Audit Log"],
      ["/profile", "Profil Saya"]
    ],
    GURU_DOSEN: [
      ["/tenant", "Dashboard"],
      ["/tenant/users", "Pengguna"],
      ["/tenant/question-bank", "Bank Soal"],
      ["/tenant/ai-generator", "AI Generator"],
      ["/tenant/cbt", "CBT"],
      ["/tenant/grading", "Penilaian"],
      ["/profile", "Profil Saya"]
    ],
    OPERATOR: [
      ["/tenant", "Dashboard"],
      ["/tenant/users", "Pengguna"],
      ["/tenant/question-bank", "Bank Soal"],
      ["/tenant/ai-generator", "AI Generator"],
      ["/tenant/cbt", "CBT"],
      ["/profile", "Profil Saya"]
    ],
    PESERTA: [
      ["/tenant", "Dashboard"],
      ["/tenant/cbt/take", "Ujian Saya"],
      ["/profile", "Profil Saya"]
    ]
  };
  const resolvedTenantRole = previewRole ?? tenantRole;
  const defaultTenantLinks: Array<[string, string]> = [
    ["/tenant", "Dashboard"],
    ["/tenant/profile", "Profil Institusi"],
    ["/tenant/users", "Pengguna"],
    ["/tenant/question-bank", "Bank Soal"],
    ["/tenant/ai-generator", "AI Generator"],
    ["/tenant/cbt", "CBT"],
    ["/tenant/grading", "Penilaian"],
    ["/tenant/roles", "Role & Permission"],
    ["/tenant/audit-logs", "Audit Log"],
    ["/profile", "Profil Saya"]
  ];

  const links: Array<[string, string]> = resolvedArea === "platform"
    ? [
          ["/platform", "Dashboard"],
          ["/platform/tenants", "Institusi"],
          ["/platform/access", "Akses Platform"],
          ["/platform/audit-logs", "Audit Log"],
          ["/profile", "Profil Saya"]
        ]
    : resolvedTenantRole
      ? tenantLinksByRole[resolvedTenantRole] ?? defaultTenantLinks
      : defaultTenantLinks;
  return (
    <div className="app-layout">
      <aside className="sidebar">
        <Link href="/" className="brand">EDSIS</Link>
        <nav>
          {links.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
        {resolvedArea === "tenant" && previewRole ? (
          <div className="preview-sidebar-card">
            <span>Mode Pratinjau</span>
            <strong>{roleLabels[previewRole] ?? previewRole}</strong>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem(rolePreviewStorageKey);
                window.location.href = "/platform";
              }}
            >
              Kembali ke Super Admin
            </button>
          </div>
        ) : null}
        <button
          type="button"
          className="sidebar-logout"
          onClick={async () => {
            try {
              await apiRequest("/auth/logout", { method: "POST" });
            } finally {
              sessionStorage.clear();
              window.location.assign("/login");
            }
          }}
        >
          Keluar
        </button>
      </aside>
      <main className="app-main">
        {resolvedArea === "tenant" && previewRole ? (
          <div className="preview-banner">
            Anda sedang melihat EDSIS sebagai{" "}
            <strong>{roleLabels[previewRole] ?? previewRole}</strong>.
            Semua pembatasan permission role tetap berlaku.
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}
