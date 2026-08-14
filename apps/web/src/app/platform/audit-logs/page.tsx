"use client";

import {
  Alert,
  Button,
  EmptyState,
  Input,
  LoadingState,
  PageHeader,
  Pagination,
  Select
} from "@edsis/ui";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";

interface PlatformAudit {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
  metadata: Record<string, unknown> | null;
  tenant: { name: string; slug: string } | null;
  actor: { fullName: string; email: string } | null;
}

export default function PlatformAuditPage() {
  const [items, setItems] = useState<PlatformAudit[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState({
    search: "",
    action: "",
    entityType: "",
    dateFrom: "",
    dateTo: "",
    sortOrder: "desc"
  });
  const [filters, setFilters] = useState(draft);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      page: String(page),
      limit: "15",
      sortOrder: filters.sortOrder
    });
    Object.entries(filters).forEach(([key, value]) => {
      if (value && key !== "sortOrder") params.set(key, value);
    });
    apiRequest<PlatformAudit[]>(`/platform/audit-logs?${params.toString()}`)
      .then((response) => {
        if (!active) return;
        setItems(response.data);
        setTotalPages(Number(response.meta?.totalPages ?? 1));
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error ? loadError.message : "Audit gagal dimuat"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, page]);

  return (
    <AppShell area="platform">
      <PageHeader
        title="Audit Log Platform"
        description="Aktivitas lintas institusi dan tindakan Super Admin."
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <form
        className="filter-panel audit-filter"
        onSubmit={(event) => {
          event.preventDefault();
          setLoading(true);
          setPage(1);
          setFilters(draft);
        }}
      >
        <Input
          aria-label="Cari audit platform"
          placeholder="Aksi, tenant, atau pelaku..."
          value={draft.search}
          onChange={(event) => setDraft((current) => ({ ...current, search: event.target.value }))}
        />
        <Input
          aria-label="Filter aksi"
          placeholder="Contoh: TENANT_"
          value={draft.action}
          onChange={(event) => setDraft((current) => ({ ...current, action: event.target.value }))}
        />
        <Input
          aria-label="Filter entitas"
          placeholder="Contoh: User"
          value={draft.entityType}
          onChange={(event) => setDraft((current) => ({ ...current, entityType: event.target.value }))}
        />
        <Input aria-label="Tanggal awal" type="date" value={draft.dateFrom} onChange={(event) => setDraft((current) => ({ ...current, dateFrom: event.target.value }))} />
        <Input aria-label="Tanggal akhir" type="date" value={draft.dateTo} onChange={(event) => setDraft((current) => ({ ...current, dateTo: event.target.value }))} />
        <Select aria-label="Urutan audit" value={draft.sortOrder} onChange={(event) => setDraft((current) => ({ ...current, sortOrder: event.target.value }))}>
          <option value="desc">Terbaru</option>
          <option value="asc">Terlama</option>
        </Select>
        <Button type="submit">Terapkan</Button>
      </form>
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="Belum ada audit" description="Aktivitas platform akan tampil di sini." />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Waktu</th><th>Aksi</th><th>Institusi</th><th>Pelaku</th><th>Entitas</th><th>Metadata</th></tr></thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>{new Date(item.createdAt).toLocaleString("id-ID")}</td>
                    <td><strong>{item.action}</strong></td>
                    <td>{item.tenant?.name ?? "Platform"}<br /><small>{item.tenant?.slug}</small></td>
                    <td>{item.actor?.fullName ?? "Sistem"}<br /><small>{item.actor?.email}</small></td>
                    <td>{item.entityType}<br /><small>{item.entityId}</small></td>
                    <td>{item.metadata ? <details><summary>Lihat</summary><pre className="metadata-json">{JSON.stringify(item.metadata, null, 2)}</pre></details> : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={(nextPage) => {
              setLoading(true);
              setPage(nextPage);
            }}
          />
        </>
      )}
    </AppShell>
  );
}
