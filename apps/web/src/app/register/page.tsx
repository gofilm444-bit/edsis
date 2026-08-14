"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, Input, Select } from "@edsis/ui";
import { passwordSchema, reservedSlugs, slugSchema } from "@edsis/validation";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthShell } from "@/components/auth-shell";
import { apiRequest } from "@/lib/api";

const schema = z
  .object({
    institutionName: z.string().min(3, "Nama institusi minimal 3 karakter"),
    institutionType: z.enum([
      "SCHOOL",
      "UNIVERSITY",
      "TRAINING_CENTER",
      "EDUCATION_ORGANIZATION"
    ]),
    slug: slugSchema.refine((value) => !reservedSlugs.has(value), "Slug tidak dapat digunakan"),
    administratorName: z.string().min(2, "Nama administrator wajib diisi"),
    administratorEmail: z.email("Email tidak valid"),
    password: passwordSchema,
    passwordConfirmation: z.string()
  })
  .refine((data) => data.password === data.passwordConfirmation, {
    path: ["passwordConfirmation"],
    message: "Konfirmasi password tidak sama"
  });
type RegisterValues = z.infer<typeof schema>;

export default function RegisterPage() {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } =
    useForm<RegisterValues>({
      resolver: zodResolver(schema),
      defaultValues: { institutionType: "SCHOOL" }
    });

  const submit = async (values: RegisterValues) => {
    setError("");
    setSuccess("");
    try {
      const response = await apiRequest("/public/tenants/register", {
        method: "POST",
        body: JSON.stringify(values)
      });
      setSuccess(response.message);
      reset();
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Pendaftaran gagal");
    }
  };

  return (
    <AuthShell>
      <div className="form-card">
        <p className="eyebrow">Pendaftaran Institusi</p>
        <h2>Bangun ruang kerja Anda</h2>
        <p>Pengajuan akan ditinjau oleh tim platform sebelum dapat digunakan.</p>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {success ? <Alert tone="success">{success}</Alert> : null}
        <form onSubmit={handleSubmit(submit)}>
          <div className="field">
            <label>Nama institusi</label>
            <Input {...register("institutionName")} />
            {errors.institutionName ? <span className="field-error">{errors.institutionName.message}</span> : null}
          </div>
          <div className="form-grid">
            <div className="field">
              <label>Jenis institusi</label>
              <Select {...register("institutionType")}>
                <option value="SCHOOL">Sekolah</option>
                <option value="UNIVERSITY">Perguruan Tinggi</option>
                <option value="TRAINING_CENTER">Lembaga Pelatihan</option>
                <option value="EDUCATION_ORGANIZATION">Organisasi Pendidikan</option>
              </Select>
            </div>
            <div className="field">
              <label>Slug</label>
              <Input placeholder="sma-harapan" {...register("slug")} />
              {errors.slug ? <span className="field-error">{errors.slug.message}</span> : null}
            </div>
          </div>
          <div className="field">
            <label>Nama administrator</label>
            <Input {...register("administratorName")} />
            {errors.administratorName ? <span className="field-error">{errors.administratorName.message}</span> : null}
          </div>
          <div className="field">
            <label>Email administrator</label>
            <Input type="email" {...register("administratorEmail")} />
            {errors.administratorEmail ? <span className="field-error">{errors.administratorEmail.message}</span> : null}
          </div>
          <div className="form-grid">
            <div className="field">
              <label>Password</label>
              <Input type="password" {...register("password")} />
              {errors.password ? <span className="field-error">{errors.password.message}</span> : null}
            </div>
            <div className="field">
              <label>Konfirmasi password</label>
              <Input type="password" {...register("passwordConfirmation")} />
              {errors.passwordConfirmation ? <span className="field-error">{errors.passwordConfirmation.message}</span> : null}
            </div>
          </div>
          <Button disabled={isSubmitting}>{isSubmitting ? "Mengirim..." : "Kirim Pendaftaran"}</Button>
        </form>
        <p className="form-foot">Sudah memiliki akun? <Link href="/login">Masuk</Link></p>
      </div>
    </AuthShell>
  );
}
