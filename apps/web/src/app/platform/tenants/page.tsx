"use client";

import {
  Alert,
  Badge,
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

interface Tenant {
  id: string;
  name: string;
  slug: string;
  email: string;
  status: string;
  institutionType: string;
}

export default function PlatformTenantsPage() {
  const [items, setItems] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    institutionType: "",
    sortBy: "createdAt",
    sortOrder: "desc"
  });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    void reloadKey;
    const params = new URLSearchParams({
      page: String(page),
      limit: "15",
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder
    });
    if (filters.search) params.set("search", filters.search);
    if (filters.status) params.set("status", filters.status);
    if (filters.institutionType) params.set("institutionType", filters.institutionType);
    let active = true;
    apiRequest<Tenant[]>(`/platform/tenants?${params.toString()}`)
      .then((response) => {
        if (!active) return;
        setItems(response.data);
        setTotalPages(Number(response.meta?.totalPages ?? 1));
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error ? loadError.message : "Data gagal dimuat"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, page, reloadKey]);

  const changeStatus = async (
    id: string,
    action: "activate" | "reject" | "suspend"
  ) => {
    await apiRequest(`/platform/tenants/${id}/${action}`, { method: "PATCH" });
    setLoading(true);
    setReloadKey((value) => value + 1);
  };

  return (
    <AppShell area="platform">
      <PageHeader
        title="Institusi"
        description="Tinjau, cari, urutkan, dan kelola status institusi."
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <form
        className="filter-panel"
        onSubmit={(event) => {
          event.preventDefault();
          setLoading(true);
          setPage(1);
          setFilters((current) => ({ ...current, search: search.trim() }));
        }}
      >
        <Input
          aria-label="Cari institusi"
          placeholder="Nama, slug, atau email..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          aria-label="Status institusi"
          value={filters.status}
          onChange={(event) => {
            setLoading(true);
            setPage(1);
            setFilters((current) => ({ ...current, status: event.target.value }));
          }}
        >
          <option value="">Semua status</option>
          <option value="PENDING">Pending</option>
          <option value="ACTIVE">Aktif</option>
          <option value="SUSPENDED">Ditangguhkan</option>
          <option value="REJECTED">Ditolak</option>
        </Select>
        <Select
          aria-label="Jenis institusi"
          value={filters.institutionType}
          onChange={(event) => {
            setLoading(true);
            setPage(1);
            setFilters((current) => ({
              ...current,
              institutionType: event.target.value
            }));
          }}
        >
          <option value="">Semua jenis</option>
          <option value="SCHOOL">Sekolah</option>
          <option value="UNIVERSITY">Perguruan Tinggi</option>
          <option value="TRAINING_CENTER">Lembaga Pelatihan</option>
          <option value="EDUCATION_ORGANIZATION">Organisasi Pendidikan</option>
        </Select>
        <Select
          aria-label="Urutkan institusi"
          value={`${filters.sortBy}:${filters.sortOrder}`}
          onChange={(event) => {
            const [sortBy, sortOrder] = event.target.value.split(":");
            setLoading(true);
            setFilters((current) => ({
              ...current,
              sortBy: sortBy ?? "createdAt",
              sortOrder: sortOrder ?? "desc"
            }));
          }}
        >
          <option value="createdAt:desc">Terbaru</option>
          <option value="createdAt:asc">Terlama</option>
          <option value="name:asc">Nama A-Z</option>
          <option value="name:desc">Nama Z-A</option>
          <option value="status:asc">Status</option>
        </Select>
        <Button type="submit">Cari</Button>
      </form>
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          title="Institusi tidak ditemukan"
          description="Ubah filter atau tunggu pengajuan baru."
        />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Institusi</th><th>Jenis</th><th>Slug</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {items.map((tenant) => (
                  <tr key={tenant.id}>
                    <td><strong>{tenant.name}</strong><br /><small>{tenant.email}</small></td>
                    <td>{tenant.institutionType}</td>
                    <td>{tenant.slug}</td>
                    <td><Badge>{tenant.status}</Badge></td>
                    <td style={{ display: "flex", gap: 6 }}>
                      {tenant.status !== "ACTIVE" ? <Button onClick={() => void changeStatus(tenant.id, "activate")}>Aktifkan</Button> : null}
                      {tenant.status === "PENDING" ? <Button className="button-danger" onClick={() => void changeStatus(tenant.id, "reject")}>Tolak</Button> : null}
                      {tenant.status === "ACTIVE" ? <Button className="button-danger" onClick={() => void changeStatus(tenant.id, "suspend")}>Tangguhkan</Button> : null}
                    </td>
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
