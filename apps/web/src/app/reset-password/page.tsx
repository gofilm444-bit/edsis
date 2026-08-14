"use client";

import { Alert, Button, Input } from "@edsis/ui";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { AuthShell } from "@/components/auth-shell";
import { apiRequest } from "@/lib/api";

function ResetForm() {
  const search = useSearchParams();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { isSubmitting } } =
    useForm<{ password: string }>();
  const token = search.get("token") ?? "";
  return (
    <div className="form-card">
      <p className="eyebrow">Password baru</p>
      <h2>Reset password</h2>
      {!token ? <Alert tone="danger">Token reset tidak tersedia.</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <form onSubmit={handleSubmit(async ({ password }) => {
        setError("");
        try {
          const response = await apiRequest<null>("/auth/reset-password", {
            method: "POST",
            body: JSON.stringify({ token, password })
          });
          setMessage(response.message);
        } catch (submissionError) {
          setError(submissionError instanceof Error ? submissionError.message : "Reset gagal");
        }
      })}>
        <div className="field">
          <label>Password baru</label>
          <Input type="password" minLength={8} required {...register("password")} />
        </div>
        <Button disabled={!token || isSubmitting}>Simpan password</Button>
      </form>
      <p className="form-foot"><Link href="/login">Kembali ke login</Link></p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return <AuthShell><Suspense fallback={<div>Memuat...</div>}><ResetForm /></Suspense></AuthShell>;
}
