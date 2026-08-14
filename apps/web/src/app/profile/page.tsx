"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Badge,
  Button,
  ConfirmationDialog,
  Input,
  LoadingState,
  PageHeader,
  Pagination
} from "@edsis/ui";
import { passwordSchema } from "@edsis/validation";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";
import { useRolePreviewFlag } from "@/lib/use-role-preview";

interface Profile {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  status: string;
  isSuperAdmin: boolean;
  platformRoles: string[];
  platformPermissions: string[];
  lastLoginAt: string | null;
}

interface Session {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  isCurrent: boolean;
  isActive: boolean;
}

interface LoginHistory {
  id: string;
  success: boolean;
  reason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

const profileSchema = z.object({
  fullName: z.string().min(2, "Nama minimal 2 karakter"),
  phone: z.string(),
  avatarUrl: z.union([z.literal(""), z.url("URL avatar tidak valid")])
});
type ProfileValues = z.infer<typeof profileSchema>;

const passwordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Password saat ini wajib diisi"),
    newPassword: passwordSchema,
    confirmation: z.string()
  })
  .refine((value) => value.newPassword === value.confirmation, {
    path: ["confirmation"],
    message: "Konfirmasi password tidak sama"
  });
type PasswordValues = z.infer<typeof passwordFormSchema>;

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [history, setHistory] = useState<LoginHistory[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPages, setHistoryPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [revokeTarget, setRevokeTarget] = useState<Session | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const readOnlyPreview = useRolePreviewFlag();

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: "", phone: "", avatarUrl: "" }
  });
  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmation: ""
    }
  });

  const loadAccount = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [profileResponse, sessionsResponse, historyResponse] =
        await Promise.all([
          apiRequest<Profile>("/auth/me"),
          apiRequest<Session[]>("/auth/sessions"),
          apiRequest<LoginHistory[]>(
            `/auth/login-history?page=${historyPage}&limit=10`
          )
        ]);
      setProfile(profileResponse.data);
      setSessions(sessionsResponse.data);
      setHistory(historyResponse.data);
      setHistoryPages(Number(historyResponse.meta?.totalPages ?? 1));
      profileForm.reset({
        fullName: profileResponse.data.fullName,
        phone: profileResponse.data.phone ?? "",
        avatarUrl: profileResponse.data.avatarUrl ?? ""
      });
      sessionStorage.setItem(
        "edsis_is_super_admin",
        String(profileResponse.data.isSuperAdmin)
      );
      sessionStorage.setItem(
        "edsis_has_platform_access",
        String(profileResponse.data.platformPermissions.length > 0)
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Akun gagal dimuat"
      );
    } finally {
      setLoading(false);
    }
  }, [historyPage, profileForm]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<Profile>("/auth/me"),
      apiRequest<Session[]>("/auth/sessions"),
      apiRequest<LoginHistory[]>(
        `/auth/login-history?page=${historyPage}&limit=10`
      )
    ])
      .then(([profileResponse, sessionsResponse, historyResponse]) => {
        if (!active) return;
        setProfile(profileResponse.data);
        setSessions(sessionsResponse.data);
        setHistory(historyResponse.data);
        setHistoryPages(Number(historyResponse.meta?.totalPages ?? 1));
        profileForm.reset({
          fullName: profileResponse.data.fullName,
          phone: profileResponse.data.phone ?? "",
          avatarUrl: profileResponse.data.avatarUrl ?? ""
        });
        sessionStorage.setItem(
          "edsis_is_super_admin",
          String(profileResponse.data.isSuperAdmin)
        );
        sessionStorage.setItem(
          "edsis_has_platform_access",
          String(profileResponse.data.platformPermissions.length > 0)
        );
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error ? loadError.message : "Akun gagal dimuat"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [historyPage, profileForm]);

  const saveProfile = async (values: ProfileValues) => {
    setError("");
    setSuccess("");
    try {
      const response = await apiRequest<Profile>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          fullName: values.fullName,
          phone: values.phone,
          ...(values.avatarUrl ? { avatarUrl: values.avatarUrl } : {})
        })
      });
      setProfile((current) => current ? { ...current, ...response.data } : response.data);
      setSuccess(response.message);
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Profil gagal disimpan"
      );
    }
  };

  const changePassword = async (values: PasswordValues) => {
    setError("");
    try {
      await apiRequest("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: values.currentPassword,
          newPassword: values.newPassword
        })
      });
      sessionStorage.clear();
      window.location.assign("/login");
    } catch (changeError) {
      setError(
        changeError instanceof Error
          ? changeError.message
          : "Password gagal diubah"
      );
    }
  };

  const revokeSession = async () => {
    if (!revokeTarget) return;
    setRevokeBusy(true);
    try {
      await apiRequest(`/auth/sessions/${revokeTarget.id}`, {
        method: "DELETE"
      });
      if (revokeTarget.isCurrent) {
        sessionStorage.clear();
        window.location.assign("/login");
        return;
      }
      setSuccess("Sesi berhasil dicabut");
      setRevokeTarget(null);
      await loadAccount();
    } catch (revokeError) {
      setError(
        revokeError instanceof Error ? revokeError.message : "Sesi gagal dicabut"
      );
    } finally {
      setRevokeBusy(false);
    }
  };

  return (
    <AppShell area="account">
      <PageHeader
        title="Profil Saya"
        description="Kelola identitas akun, keamanan, sesi, dan riwayat login."
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      {readOnlyPreview ? (
        <Alert>
          Profil ini tetap milik Super Admin. Saat mode pratinjau aktif, seluruh
          perubahan akun dan sesi dinonaktifkan.
        </Alert>
      ) : null}
      {loading || !profile ? (
        <LoadingState />
      ) : (
        <>
          <div className="detail-grid">
            <div className="detail-item"><span>Email</span><strong>{profile.email}</strong></div>
            <div className="detail-item"><span>Status</span><Badge>{profile.status}</Badge></div>
            <div className="detail-item">
              <span>Tipe akun</span>
              <strong>
                {profile.platformRoles.length > 0
                  ? `Platform: ${profile.platformRoles.join(", ")}`
                  : "Pengguna Institusi"}
              </strong>
            </div>
            <div className="detail-item"><span>Login terakhir</span><strong>{profile.lastLoginAt ? new Date(profile.lastLoginAt).toLocaleString("id-ID") : "-"}</strong></div>
          </div>

          <div className="section-heading"><h2>Informasi Profil</h2></div>
          <form className="card stack" onSubmit={profileForm.handleSubmit(saveProfile)}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="profile-name">Nama lengkap</label>
                <Input id="profile-name" {...profileForm.register("fullName")} />
                {profileForm.formState.errors.fullName ? <span className="field-error">{profileForm.formState.errors.fullName.message}</span> : null}
              </div>
              <div className="field">
                <label htmlFor="profile-phone">Telepon</label>
                <Input id="profile-phone" {...profileForm.register("phone")} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="profile-avatar">URL avatar</label>
              <Input id="profile-avatar" {...profileForm.register("avatarUrl")} />
              {profileForm.formState.errors.avatarUrl ? <span className="field-error">{profileForm.formState.errors.avatarUrl.message}</span> : null}
            </div>
            {!readOnlyPreview ? (
              <div><Button disabled={profileForm.formState.isSubmitting}>Simpan Profil</Button></div>
            ) : null}
          </form>

          <div className="section-heading"><h2>Ganti Password</h2></div>
          <form className="card stack" onSubmit={passwordForm.handleSubmit(changePassword)}>
            <div className="field">
              <label htmlFor="current-password">Password saat ini</label>
                <Input id="current-password" type="password" disabled={readOnlyPreview} {...passwordForm.register("currentPassword")} />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="new-password">Password baru</label>
                <Input id="new-password" type="password" disabled={readOnlyPreview} {...passwordForm.register("newPassword")} />
                {passwordForm.formState.errors.newPassword ? <span className="field-error">{passwordForm.formState.errors.newPassword.message}</span> : null}
              </div>
              <div className="field">
                <label htmlFor="password-confirmation">Konfirmasi password</label>
                <Input id="password-confirmation" type="password" disabled={readOnlyPreview} {...passwordForm.register("confirmation")} />
                {passwordForm.formState.errors.confirmation ? <span className="field-error">{passwordForm.formState.errors.confirmation.message}</span> : null}
              </div>
            </div>
            {!readOnlyPreview ? (
              <div><Button disabled={passwordForm.formState.isSubmitting}>Ganti Password</Button></div>
            ) : null}
          </form>

          <div className="section-heading"><h2>Sesi Aktif</h2></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Perangkat</th><th>IP</th><th>Dibuat</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {sessions.map((session) => (
                  <tr key={session.id}>
                    <td>{session.userAgent || "Tidak diketahui"}</td>
                    <td>{session.ipAddress || "-"}</td>
                    <td>{new Date(session.createdAt).toLocaleString("id-ID")}</td>
                    <td><Badge>{session.isCurrent ? "SESI INI" : session.isActive ? "AKTIF" : "DICABUT"}</Badge></td>
                    <td>{session.isActive && !readOnlyPreview ? <Button className="button-danger" onClick={() => setRevokeTarget(session)}>Cabut</Button> : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="section-heading"><h2>Riwayat Login</h2></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Waktu</th><th>Status</th><th>IP</th><th>Perangkat</th></tr></thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td>{new Date(item.createdAt).toLocaleString("id-ID")}</td>
                    <td><Badge>{item.success ? "BERHASIL" : "GAGAL"}</Badge></td>
                    <td>{item.ipAddress || "-"}</td>
                    <td>{item.userAgent || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={historyPage}
            totalPages={historyPages}
            onPageChange={(nextPage) => {
              setLoading(true);
              setHistoryPage(nextPage);
            }}
          />
        </>
      )}
      <ConfirmationDialog
        open={Boolean(revokeTarget)}
        title="Cabut sesi?"
        description={revokeTarget?.isCurrent ? "Sesi saat ini akan berakhir dan Anda harus login kembali." : "Perangkat tersebut akan kehilangan akses ke EDSIS."}
        confirmLabel="Cabut Sesi"
        busy={revokeBusy}
        onClose={() => setRevokeTarget(null)}
        onConfirm={() => void revokeSession()}
      />
    </AppShell>
  );
}
