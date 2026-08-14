"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, Input, LoadingState, PageHeader, Textarea } from "@edsis/ui";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";
import { useRolePreviewFlag } from "@/lib/use-role-preview";

const schema = z.object({
  name: z.string().min(3, "Nama institusi minimal 3 karakter"),
  email: z.email("Email institusi tidak valid"),
  phone: z.string(),
  address: z.string(),
  logoUrl: z.union([z.literal(""), z.url("URL logo tidak valid")]),
  primaryColor: z.union([
    z.literal(""),
    z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Gunakan format warna #RRGGBB")
  ])
});

type ProfileValues = z.infer<typeof schema>;

interface TenantProfile extends ProfileValues {
  id: string;
  slug: string;
  status: string;
  institutionType: string;
}

export default function TenantProfilePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const readOnly = useRolePreviewFlag();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting }
  } = useForm<ProfileValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      address: "",
      logoUrl: "",
      primaryColor: ""
    }
  });

  useEffect(() => {
    let active = true;
    apiRequest<TenantProfile>("/tenant/profile")
      .then((response) => {
        if (!active) return;
        reset({
          name: response.data.name,
          email: response.data.email,
          phone: response.data.phone ?? "",
          address: response.data.address ?? "",
          logoUrl: response.data.logoUrl ?? "",
          primaryColor: response.data.primaryColor ?? ""
        });
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error ? loadError.message : "Profil gagal dimuat"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reset]);

  const submit = async (values: ProfileValues) => {
    setError("");
    setSuccess("");
    try {
      const payload = {
        name: values.name,
        email: values.email,
        phone: values.phone,
        address: values.address,
        ...(values.logoUrl ? { logoUrl: values.logoUrl } : {}),
        ...(values.primaryColor ? { primaryColor: values.primaryColor } : {})
      };
      const response = await apiRequest<TenantProfile>("/tenant/profile", {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
      setSuccess(response.message);
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Profil gagal diperbarui"
      );
    }
  };

  return (
    <AppShell area="tenant">
      <PageHeader
        title="Profil Institusi"
        description="Identitas dan tampilan dasar institusi pada EDSIS."
      />
      {readOnly ? (
        <Alert>Mode pratinjau bersifat hanya-baca. Formulir tidak dapat disimpan.</Alert>
      ) : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      {loading ? (
        <LoadingState />
      ) : (
        <form className="card stack" onSubmit={handleSubmit(submit)}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="tenant-name">Nama institusi</label>
              <Input id="tenant-name" disabled={readOnly} {...register("name")} />
              {errors.name ? (
                <span className="field-error">{errors.name.message}</span>
              ) : null}
            </div>
            <div className="field">
              <label htmlFor="tenant-email">Email institusi</label>
              <Input
                id="tenant-email"
                type="email"
                disabled={readOnly}
                {...register("email")}
              />
              {errors.email ? (
                <span className="field-error">{errors.email.message}</span>
              ) : null}
            </div>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="tenant-phone">Telepon</label>
              <Input id="tenant-phone" disabled={readOnly} {...register("phone")} />
            </div>
            <div className="field">
              <label htmlFor="tenant-color">Warna utama</label>
              <Input
                id="tenant-color"
                placeholder="#1A9A8A"
                disabled={readOnly}
                {...register("primaryColor")}
              />
              {errors.primaryColor ? (
                <span className="field-error">
                  {errors.primaryColor.message}
                </span>
              ) : null}
            </div>
          </div>
          <div className="field">
            <label htmlFor="tenant-address">Alamat</label>
            <Textarea
              id="tenant-address"
              disabled={readOnly}
              {...register("address")}
            />
          </div>
          <div className="field">
            <label htmlFor="tenant-logo">URL logo</label>
            <Input
              id="tenant-logo"
              placeholder="https://..."
              disabled={readOnly}
              {...register("logoUrl")}
            />
            {errors.logoUrl ? (
              <span className="field-error">{errors.logoUrl.message}</span>
            ) : null}
          </div>
          {!readOnly ? (
            <div>
              <Button disabled={isSubmitting}>
                {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </div>
          ) : null}
        </form>
      )}
    </AppShell>
  );
}
