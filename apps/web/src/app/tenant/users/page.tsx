"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Badge,
  Button,
  ConfirmationDialog,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  Select
} from "@edsis/ui";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { ApiRequestError, apiRequest, type ApiErrorDetail } from "@/lib/api";
import { useRolePreviewFlag } from "@/lib/use-role-preview";

interface Membership {
  id: string;
  status: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    status: string;
  };
  roles: { role: { id: string; code: string; name: string } }[];
}

interface Role {
  id: string;
  code: string;
  name: string;
}

const phoneSchema = z
  .string()
  .regex(
    /^(?:$|08\d{8,11}|\+628\d{8,12})$/,
    "Nomor telepon tidak valid. Gunakan format 08xxxxxxxxxx atau +628xxxxxxxxxx."
  );

const optionalPasswordSchema = z.string().superRefine((value, context) => {
  if (!value) return;
  if (value.length < 8) {
    context.addIssue({
      code: "custom",
      message: "Password minimal terdiri dari 8 karakter."
    });
  }
  if (!/[A-Z]/.test(value)) {
    context.addIssue({
      code: "custom",
      message: "Password harus mengandung minimal satu huruf besar."
    });
  }
  if (!/[a-z]/.test(value)) {
    context.addIssue({
      code: "custom",
      message: "Password harus mengandung minimal satu huruf kecil."
    });
  }
  if (!/\d/.test(value)) {
    context.addIssue({
      code: "custom",
      message: "Password harus mengandung minimal satu angka."
    });
  }
});

const userSchema = z.object({
  fullName: z
    .string()
    .min(1, "Nama lengkap wajib diisi.")
    .min(2, "Nama lengkap minimal terdiri dari 2 karakter."),
  email: z
    .string()
    .min(1, "Email wajib diisi.")
    .email("Format email tidak valid. Contoh: nama@institusi.ac.id"),
  phone: phoneSchema,
  password: optionalPasswordSchema,
  roleCodes: z.array(z.string()).min(1, "Pilih minimal satu role untuk pengguna.")
});
type UserValues = z.infer<typeof userSchema>;

const fieldIdByName: Record<keyof UserValues, string> = {
  fullName: "user-name",
  email: "user-email",
  phone: "user-phone",
  password: "user-password",
  roleCodes: "user-roles"
};

function fieldNameFromApi(field: string): keyof UserValues | null {
  const normalized = field === "roles" ? "roleCodes" : field;
  return ["fullName", "email", "phone", "password", "roleCodes"].includes(
    normalized
  )
    ? (normalized as keyof UserValues)
    : null;
}

function uniqueMessages(details: ApiErrorDetail[]) {
  return [...new Set(details.map(({ message }) => message))];
}

function hasMappedField(
  detail: ApiErrorDetail & { fieldName: keyof UserValues | null }
): detail is ApiErrorDetail & { fieldName: keyof UserValues } {
  return detail.fieldName !== null;
}

function UserFormModal({
  open,
  membership,
  roles,
  onClose,
  onSaved
}: {
  open: boolean;
  membership: Membership | null;
  roles: Role[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [error, setError] = useState("");
  const [errorSummary, setErrorSummary] = useState<string[]>([]);
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    setFocus,
    formState: { errors, isSubmitting }
  } = useForm<UserValues>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      password: "",
      roleCodes: []
    }
  });

  useEffect(() => {
    if (!open) return;
    reset({
      fullName: membership?.user.fullName ?? "",
      email: membership?.user.email ?? "",
      phone: membership?.user.phone ?? "",
      password: "",
      roleCodes: membership?.roles.map(({ role }) => role.code) ?? []
    });
  }, [membership, open, reset]);

  const submit = async (values: UserValues) => {
    if (!membership && !values.password) {
      const message = "Password awal wajib diisi.";
      setFieldError("password", { message });
      setError("Data belum dapat disimpan. Periksa kembali kolom yang ditandai.");
      setErrorSummary([message]);
      setFocus("password");
      return;
    }
    setError("");
    setErrorSummary([]);
    try {
      if (membership) {
        await apiRequest(`/tenant/users/${membership.user.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            fullName: values.fullName,
            phone: values.phone
          })
        });
        await apiRequest(`/tenant/users/${membership.user.id}/roles`, {
          method: "PATCH",
          body: JSON.stringify({ roleCodes: values.roleCodes })
        });
        onSaved("Pengguna dan role berhasil diperbarui");
      } else {
        const response = await apiRequest("/tenant/users", {
          method: "POST",
          body: JSON.stringify(values)
        });
        onSaved(response.message);
      }
      setError("");
      setErrorSummary([]);
      onClose();
    } catch (submissionError) {
      if (submissionError instanceof ApiRequestError) {
        const mappedDetails = submissionError.details
          .map((detail) => ({
            ...detail,
            fieldName: fieldNameFromApi(detail.field)
          }))
          .filter(hasMappedField);
        mappedDetails.forEach((detail) => {
          setFieldError(detail.fieldName, { message: detail.message });
        });
        const firstField = mappedDetails[0]?.fieldName;
        if (firstField) {
          setFocus(firstField);
          document
            .getElementById(fieldIdByName[firstField])
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        setError(submissionError.message);
        setErrorSummary(
          mappedDetails.length > 0
            ? uniqueMessages(mappedDetails)
            : [submissionError.message]
        );
        return;
      }
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Pengguna gagal disimpan"
      );
      setErrorSummary([]);
    }
  };

  const closeForm = () => {
    setError("");
    setErrorSummary([]);
    onClose();
  };

  return (
    <Modal
      open={open}
      title={membership ? "Edit Pengguna" : "Tambah Pengguna"}
      description="Data pengguna hanya akan berlaku pada institusi aktif."
      onClose={closeForm}
    >
      {error ? (
        <Alert tone="danger">
          <strong>{error}</strong>
          {errorSummary.length > 0 ? (
            <ul className="error-summary">
              {errorSummary.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}
      <form className="stack" onSubmit={handleSubmit(submit)}>
        <div className="field">
          <label htmlFor="user-name">Nama lengkap</label>
          <Input
            id="user-name"
            aria-describedby={errors.fullName ? "user-name-error" : undefined}
            aria-invalid={Boolean(errors.fullName)}
            className={errors.fullName ? "input-error" : ""}
            {...register("fullName")}
          />
          {errors.fullName ? (
            <span className="field-error" id="user-name-error">
              {errors.fullName.message}
            </span>
          ) : null}
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="user-email">Email</label>
            <Input
              id="user-email"
              type="email"
              disabled={Boolean(membership)}
              aria-describedby={errors.email ? "user-email-error" : undefined}
              aria-invalid={Boolean(errors.email)}
              className={errors.email ? "input-error" : ""}
              {...register("email")}
            />
            {errors.email ? (
              <span className="field-error" id="user-email-error">
                {errors.email.message}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="user-phone">Telepon</label>
            <Input
              id="user-phone"
              aria-describedby={errors.phone ? "user-phone-error" : undefined}
              aria-invalid={Boolean(errors.phone)}
              className={errors.phone ? "input-error" : ""}
              {...register("phone")}
            />
            {errors.phone ? (
              <span className="field-error" id="user-phone-error">
                {errors.phone.message}
              </span>
            ) : null}
          </div>
        </div>
        {!membership ? (
          <div className="field">
            <label htmlFor="user-password">Password awal</label>
            <Input
              id="user-password"
              type="password"
              aria-describedby={errors.password ? "user-password-error" : undefined}
              aria-invalid={Boolean(errors.password)}
              className={errors.password ? "input-error" : ""}
              {...register("password")}
            />
            {errors.password ? (
              <span className="field-error" id="user-password-error">
                {errors.password.message}
              </span>
            ) : null}
          </div>
        ) : null}
        <div className="field">
          <label id="user-roles-label">Role</label>
          <div
            aria-describedby={errors.roleCodes ? "user-roles-error" : undefined}
            aria-labelledby="user-roles-label"
            className="checkbox-grid"
            id="user-roles"
            role="group"
          >
            {roles.map((role) => (
              <label className="checkbox-item" key={role.id}>
                <input
                  type="checkbox"
                  value={role.code}
                  {...register("roleCodes")}
                />
                <span>{role.name}</span>
              </label>
            ))}
          </div>
          {errors.roleCodes ? (
            <span className="field-error" id="user-roles-error">
              {errors.roleCodes.message}
            </span>
          ) : null}
        </div>
        <div className="modal-actions">
          <Button className="button-secondary" type="button" onClick={closeForm}>
            Batal
          </Button>
          <Button disabled={isSubmitting}>
            {isSubmitting ? "Menyimpan pengguna..." : "Simpan"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function TenantUsersPage() {
  const [items, setItems] = useState<Membership[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [sortValue, setSortValue] = useState("createdAt:desc");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Membership | null>(null);
  const [deleting, setDeleting] = useState<Membership | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const readOnly = useRolePreviewFlag();

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sortBy, sortOrder] = sortValue.split(":");
      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
        search: query,
        sortBy: sortBy ?? "createdAt",
        sortOrder: sortOrder ?? "desc"
      });
      if (statusFilter) params.set("status", statusFilter);
      if (roleFilter) params.set("roleCode", roleFilter);
      const response = await apiRequest<Membership[]>(
        `/tenant/users?${params.toString()}`
      );
      setItems(response.data);
      setTotalPages(Number(response.meta?.totalPages ?? 1));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Data gagal dimuat"
      );
    } finally {
      setLoading(false);
    }
  }, [page, query, roleFilter, sortValue, statusFilter]);

  useEffect(() => {
    let active = true;
    const [sortBy, sortOrder] = sortValue.split(":");
    const params = new URLSearchParams({
      page: String(page),
      limit: "10",
      search: query,
      sortBy: sortBy ?? "createdAt",
      sortOrder: sortOrder ?? "desc"
    });
    if (statusFilter) params.set("status", statusFilter);
    if (roleFilter) params.set("roleCode", roleFilter);
    apiRequest<Membership[]>(
      `/tenant/users?${params.toString()}`
    )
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
  }, [page, query, roleFilter, sortValue, statusFilter]);

  useEffect(() => {
    if (readOnly) return;
    apiRequest<Role[]>("/tenant/roles")
      .then((response) => setRoles(response.data))
      .catch(() => setRoles([]));
  }, [readOnly]);

  const saved = (message: string) => {
    setSuccess(message);
    void loadUsers();
  };

  const removeUser = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setError("");
    try {
      const response = await apiRequest<null>(
        `/tenant/users/${deleting.user.id}`,
        { method: "DELETE" }
      );
      setSuccess(response.message);
      setDeleting(null);
      await loadUsers();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Pengguna gagal dihapus"
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  const canManage = !readOnly && roles.length > 0;

  return (
    <AppShell area="tenant">
      <PageHeader
        title="Pengguna Institusi"
        description="Cari, tambahkan, dan kelola role pengguna pada tenant aktif."
        action={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null);
                setError("");
                setFormOpen(true);
              }}
            >
              Tambah Pengguna
            </Button>
          ) : undefined
        }
      />
      {readOnly ? (
        <Alert>Mode pratinjau bersifat hanya-baca.</Alert>
      ) : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      <form
        className="filter-panel"
        onSubmit={(event) => {
          event.preventDefault();
          setLoading(true);
          setPage(1);
          setQuery(search.trim());
        }}
      >
        <Input
          aria-label="Cari pengguna"
          placeholder="Cari nama atau email..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          aria-label="Status membership"
          value={statusFilter}
          onChange={(event) => {
            setLoading(true);
            setPage(1);
            setStatusFilter(event.target.value);
          }}
        >
          <option value="">Semua status</option>
          <option value="ACTIVE">Aktif</option>
          <option value="INACTIVE">Tidak aktif</option>
          <option value="SUSPENDED">Ditangguhkan</option>
        </Select>
        <Select
          aria-label="Role pengguna"
          value={roleFilter}
          onChange={(event) => {
            setLoading(true);
            setPage(1);
            setRoleFilter(event.target.value);
          }}
        >
          <option value="">Semua role</option>
          {roles.map((role) => (
            <option value={role.code} key={role.id}>{role.name}</option>
          ))}
        </Select>
        <Select
          aria-label="Urutkan pengguna"
          value={sortValue}
          onChange={(event) => {
            setLoading(true);
            setPage(1);
            setSortValue(event.target.value);
          }}
        >
          <option value="createdAt:desc">Terbaru</option>
          <option value="createdAt:asc">Terlama</option>
          <option value="fullName:asc">Nama A-Z</option>
          <option value="fullName:desc">Nama Z-A</option>
          <option value="email:asc">Email A-Z</option>
          <option value="status:asc">Status</option>
        </Select>
        <Button type="submit">Cari</Button>
      </form>
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          title="Pengguna tidak ditemukan"
          description="Ubah pencarian atau tambahkan pengguna baru."
        />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Pengguna</th><th>Status</th><th>Role</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.user.fullName}</strong><br />
                      <small>{item.user.email}</small>
                    </td>
                    <td><Badge>{item.status}</Badge></td>
                    <td>{item.roles.map(({ role }) => role.name).join(", ")}</td>
                    <td>
                      {canManage ? (
                        <div style={{ display: "flex", gap: 7 }}>
                          <Button
                            className="button-secondary"
                            onClick={() => {
                              setEditing(item);
                              setError("");
                              setFormOpen(true);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            className="button-danger"
                            onClick={() => setDeleting(item)}
                          >
                            Hapus
                          </Button>
                        </div>
                      ) : (
                        <span>-</span>
                      )}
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
      <UserFormModal
        open={formOpen}
        membership={editing}
        roles={roles}
        onClose={() => setFormOpen(false)}
        onSaved={saved}
      />
      <ConfirmationDialog
        open={Boolean(deleting)}
        title="Hapus pengguna dari institusi?"
        description={`${deleting?.user.fullName ?? "Pengguna"} akan kehilangan akses ke tenant ini.`}
        confirmLabel="Hapus Pengguna"
        busy={deleteBusy}
        onClose={() => setDeleting(null)}
        onConfirm={() => void removeUser()}
      />
    </AppShell>
  );
}
