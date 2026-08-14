"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, Input } from "@edsis/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthShell } from "@/components/auth-shell";
import { apiRequest } from "@/lib/api";

const schema = z.object({
  email: z.email("Email tidak valid"),
  password: z.string().min(1, "Password wajib diisi")
});
type LoginValues = z.infer<typeof schema>;

interface LoginResult {
  accessToken: string;
  user: {
    isSuperAdmin: boolean;
    platformRoles: string[];
    platformPermissions: string[];
  };
}

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<LoginValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: LoginValues) => {
    setError("");
    try {
      const response = await apiRequest<LoginResult>("/auth/login", {
        method: "POST",
        body: JSON.stringify(values)
      });
      sessionStorage.setItem("edsis_access_token", response.data.accessToken);
      sessionStorage.setItem(
        "edsis_is_super_admin",
        String(response.data.user.isSuperAdmin)
      );
      const hasPlatformAccess =
        response.data.user.platformPermissions.length > 0;
      sessionStorage.setItem(
        "edsis_has_platform_access",
        String(hasPlatformAccess)
      );
      if (hasPlatformAccess) {
        router.push("/platform");
        return;
      }
      const profile = await apiRequest<{
        memberships: {
          tenant: { slug: string; status: string };
          roles: string[];
        }[];
      }>("/auth/me");
      const active = profile.data.memberships.find((item) => item.tenant.status === "ACTIVE");
      if (active) {
        sessionStorage.setItem("edsis_tenant_slug", active.tenant.slug);
        sessionStorage.setItem("edsis_tenant_roles", JSON.stringify(active.roles));
        router.push("/tenant");
      } else {
        setError("Institusi Anda belum aktif. Silakan menunggu persetujuan platform.");
      }
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Login gagal");
    }
  };

  return (
    <AuthShell>
      <div className="form-card">
        <p className="eyebrow">Selamat datang kembali</p>
        <h2>Masuk ke EDSIS</h2>
        <p>Gunakan akun yang terhubung dengan institusi Anda.</p>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <Input id="email" type="email" autoComplete="email" {...register("email")} />
            {errors.email ? <span className="field-error">{errors.email.message}</span> : null}
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <Input id="password" type="password" autoComplete="current-password" {...register("password")} />
            {errors.password ? <span className="field-error">{errors.password.message}</span> : null}
          </div>
          <Button disabled={isSubmitting}>{isSubmitting ? "Memproses..." : "Masuk"}</Button>
        </form>
        <p className="form-foot">
          <Link href="/forgot-password">Lupa password?</Link><br /><br />
          Institusi belum terdaftar? <Link href="/register">Daftar di sini</Link>
        </p>
      </div>
    </AuthShell>
  );
}
