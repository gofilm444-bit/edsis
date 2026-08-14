"use client";

import { Alert, Button, Input } from "@edsis/ui";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AuthShell } from "@/components/auth-shell";
import { apiRequest } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<{ email: string }>();
  return (
    <AuthShell>
      <div className="form-card">
        <p className="eyebrow">Pemulihan akun</p>
        <h2>Lupa password</h2>
        <p>Masukkan email akun. Respons dibuat generik demi keamanan.</p>
        {message ? <Alert tone="success">{message}</Alert> : null}
        <form onSubmit={handleSubmit(async (values) => {
          const response = await apiRequest<null>("/auth/forgot-password", {
            method: "POST",
            body: JSON.stringify(values)
          });
          setMessage(response.message);
        })}>
          <div className="field">
            <label htmlFor="forgot-email">Email</label>
            <Input id="forgot-email" type="email" required {...register("email")} />
          </div>
          <Button disabled={isSubmitting}>Kirim instruksi</Button>
        </form>
        <p className="form-foot"><Link href="/login">Kembali ke login</Link></p>
      </div>
    </AuthShell>
  );
}
