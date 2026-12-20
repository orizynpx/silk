"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { OrganizationLevel, VerificationStatus } from "@prisma/client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { OfficialBadge } from "@/components/shared/official-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { createUploadTicket } from "@/features/files/actions";
import { updateOrganizationProfile } from "@/features/organizations/actions";
import {
  ORGANIZATION_LEVEL_LABELS,
  updateOrganizationProfileSchema,
  type UpdateOrganizationProfileFormValues,
} from "@/features/organizations/schemas";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const LEVEL_OPTIONS: readonly OrganizationLevel[] = [
  OrganizationLevel.study_program,
  OrganizationLevel.faculty,
  OrganizationLevel.university,
];

interface OrganizationProfileFormProps {
  initialName: string;
  username: string;
  email: string | null;
  level: OrganizationLevel;
  description: string | null;
  verificationStatus: VerificationStatus;
  official: boolean;
}

export function OrganizationProfileForm({
  initialName,
  username,
  email,
  level,
  description,
  verificationStatus,
  official,
}: OrganizationProfileFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateOrganizationProfileFormValues>({
    resolver: zodResolver(updateOrganizationProfileSchema),
    defaultValues: {
      name: initialName,
      level,
      description: description ?? "",
    },
  });

  function onSubmit(values: UpdateOrganizationProfileFormValues) {
    setServerError(null);

    startTransition(async () => {
      let avatarStorageKey: string | undefined;

      if (avatarFile) {
        const ticketRes = await createUploadTicket({
          purpose: "avatar",
          filename: avatarFile.name,
          size: avatarFile.size,
          mimeType: avatarFile.type || "image/jpeg",
        });

        if (!ticketRes.success) {
          setServerError(ticketRes.error);
          return;
        }

        const supabase = createSupabaseBrowserClient();
        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .uploadToSignedUrl(
            ticketRes.data.storageKey,
            ticketRes.data.token,
            avatarFile,
            { contentType: avatarFile.type || "image/jpeg" }
          );

        if (uploadError) {
          setServerError("Gagal mengunggah gambar profil. Silakan coba lagi.");
          return;
        }

        avatarStorageKey = ticketRes.data.storageKey;
      }

      const result = await updateOrganizationProfile({
        ...values,
        avatarStorageKey,
      });

      if (!result.success) {
        setServerError(result.error);
        return;
      }

      setAvatarFile(null);
      toast.success(
        verificationStatus === VerificationStatus.rejected
          ? "Profil organisasi diperbarui dan diajukan kembali untuk verifikasi admin."
          : "Profil organisasi berhasil diperbarui."
      );
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-lg border border-border bg-card p-6"
      noValidate
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-card-foreground">
            Profil Organisasi
          </h2>
          <p className="text-sm text-muted-foreground">
            Username dan email tidak dapat diubah sendiri.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={verificationStatus} kind="verification" />
          <OfficialBadge
            official={
              verificationStatus === VerificationStatus.verified && official
            }
            label="Organisasi Resmi"
          />
        </div>
      </div>

      {verificationStatus === VerificationStatus.rejected ? (
        <div
          role="status"
          className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          Verifikasi organisasi kamu sebelumnya ditolak. Menyimpan perubahan
          profil akan mengajukan verifikasi ulang ke admin (status kembali
          menunggu).
        </div>
      ) : null}

      {serverError ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {serverError}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="org-profile-name"
          className="block text-sm font-medium text-foreground"
        >
          Nama Organisasi
        </label>
        <input
          id="org-profile-name"
          type="text"
          disabled={isPending}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
          {...register("name")}
        />
        {errors.name ? (
          <p className="text-xs text-destructive">{errors.name.message}</p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="org-profile-username"
            className="block text-sm font-medium text-muted-foreground"
          >
            Username (hanya baca)
          </label>
          <input
            id="org-profile-username"
            type="text"
            value={username}
            readOnly
            disabled
            className="flex h-10 w-full rounded-md border border-input bg-muted px-3 py-2 text-sm text-muted-foreground"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="org-profile-email"
            className="block text-sm font-medium text-muted-foreground"
          >
            Email (hanya baca)
          </label>
          <input
            id="org-profile-email"
            type="email"
            value={email ?? "-"}
            readOnly
            disabled
            className="flex h-10 w-full rounded-md border border-input bg-muted px-3 py-2 text-sm text-muted-foreground"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="org-profile-level"
          className="block text-sm font-medium text-foreground"
        >
          Tingkat Organisasi
        </label>
        <select
          id="org-profile-level"
          disabled={isPending}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
          {...register("level")}
        >
          {LEVEL_OPTIONS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {ORGANIZATION_LEVEL_LABELS[lvl]}
            </option>
          ))}
        </select>
        {errors.level ? (
          <p className="text-xs text-destructive">{errors.level.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="org-profile-description"
          className="block text-sm font-medium text-foreground"
        >
          Deskripsi
        </label>
        <textarea
          id="org-profile-description"
          rows={4}
          disabled={isPending}
          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
          {...register("description")}
        />
        {errors.description ? (
          <p className="text-xs text-destructive">
            {errors.description.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="org-profile-avatar"
          className="block text-sm font-medium text-foreground"
        >
          Logo / Foto Profil (Opsional, maks. 5 MB)
        </label>
        <input
          id="org-profile-avatar"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          disabled={isPending}
          onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)}
          className="block w-full text-sm text-foreground file:mr-4 file:rounded-md file:border file:border-border file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-secondary-foreground hover:file:bg-secondary/80"
        />
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Menyimpan..." : "Simpan Profil Organisasi"}
      </Button>
    </form>
  );
}
