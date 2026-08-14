"use client";

import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Pagination
} from "@edsis/ui";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";

interface PlatformRole {
  id: string;
  code: string;
  name: string;
  permissions: { permission: { id: string; code: string } }[];
}

interface PlatformUser {
  id: string;
  fullName: string;
  email: string;
  status: string;
  platformRoles: { role: { id: string; code: string; name: string } }[];
}

export default function PlatformAccessPage() {
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [roles, setRoles] = useState<PlatformRole[]>([]);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editing, setEditing] = useState<PlatformUser | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<PlatformUser[]>(
        `/platform/users?page=${page}&limit=15&search=${encodeURIComponent(query)}`
      ),
      apiRequest<PlatformRole[]>("/platform/roles")
    ])
      .then(([usersResponse, rolesResponse]) => {
        if (!active) return;
        setUsers(usersResponse.data);
        setTotalPages(Number(usersResponse.meta?.totalPages ?? 1));
        setRoles(rolesResponse.data);
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error ? loadError.message : "Akses platform gagal dimuat"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, query]);

  const openEditor = (user: PlatformUser) => {
    setEditing(user);
    setSelectedRoles(user.platformRoles.map(({ role }) => role.code));
  };

  const saveRoles = async () => {
    if (!editing) return;
    setSaving(true);
    setError("");
    try {
      const response = await apiRequest(`/platform/users/${editing.id}/roles`, {
        method: "PATCH",
        body: JSON.stringify({ roleCodes: selectedRoles })
      });
      setSuccess(response.message);
      setUsers((current) =>
        current.map((user) =>
          user.id === editing.id
            ? {
                ...user,
                platformRoles: roles
                  .filter((role) => selectedRoles.includes(role.code))
                  .map((role) => ({ role }))
              }
            : user
        )
      );
      setEditing(null);
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Role platform gagal disimpan"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell area="platform">
      <PageHeader
        title="Akses Platform"
        description="Kelola role platform berbasis permission untuk pengguna EDSIS."
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      <form
        className="toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setLoading(true);
          setPage(1);
          setQuery(search.trim());
        }}
      >
        <Input
          aria-label="Cari pengguna platform"
          placeholder="Cari nama atau email..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Button type="submit">Cari</Button>
      </form>
      {loading ? (
        <LoadingState />
      ) : users.length === 0 ? (
        <EmptyState title="Pengguna tidak ditemukan" description="Ubah pencarian pengguna." />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Pengguna</th><th>Status</th><th>Role Platform</th><th>Aksi</th></tr></thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td><strong>{user.fullName}</strong><br /><small>{user.email}</small></td>
                    <td><Badge>{user.status}</Badge></td>
                    <td>{user.platformRoles.map(({ role }) => role.name).join(", ") || "-"}</td>
                    <td><Button className="button-secondary" onClick={() => openEditor(user)}>Kelola Role</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} onPageChange={(nextPage) => { setLoading(true); setPage(nextPage); }} />
        </>
      )}
      <Modal
        open={Boolean(editing)}
        title="Kelola Role Platform"
        description={editing ? `${editing.fullName} - ${editing.email}` : undefined}
        onClose={() => setEditing(null)}
      >
        <div className="stack">
          {roles.map((role) => (
            <label className="checkbox-item" key={role.id}>
              <input
                type="checkbox"
                checked={selectedRoles.includes(role.code)}
                onChange={(event) =>
                  setSelectedRoles((current) =>
                    event.target.checked
                      ? [...current, role.code]
                      : current.filter((code) => code !== role.code)
                  )
                }
              />
              <span>
                <strong>{role.name}</strong><br />
                <small>{role.permissions.length} permission</small>
              </span>
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <Button className="button-secondary" onClick={() => setEditing(null)}>Batal</Button>
          <Button disabled={saving} onClick={() => void saveRoles()}>{saving ? "Menyimpan..." : "Simpan Role"}</Button>
        </div>
      </Modal>
    </AppShell>
  );
}
