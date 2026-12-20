"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { updateAdminProfile } from "@/features/auth/actions";
import { createUploadTicket, updateAvatar } from "@/features/files/actions";
import {
  updateAdminProfileSchema,
  type UpdateAdminProfileInput,
} from "@/features/auth/schemas";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

interface AdminProfileFormProps {
  userId: string;
  initialName: string;
  username: string;
  email: string | null;
  hasAvatar: boolean;
}

export function AdminProfileForm({
  userId,
  initialName,
  username,
  email,
  hasAvatar,
}: AdminProfileFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [avatarUploaded, setAvatarUploaded] = useState(hasAvatar);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateAdminProfileInput>({
    resolver: zodResolver(updateAdminProfileSchema),
    defaultValues: {
      name: initialName,
      username,
      email: email ?? "",
    },
  });

  const displayName =
    useWatch({ control, name: "name" }) || initialName;

  function handleAvatarChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    startTransition(async () => {
      const ticketRes = await createUploadTicket({
        purpose: "avatar",
        filename: file.name,
        size: file.size,
        mimeType: file.type || "image/jpeg",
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
          file,
          { contentType: file.type || "image/jpeg" }
        );

      if (uploadError) {
        setServerError("Gagal mengunggah foto profil. Silakan coba lagi.");
        return;
      }

      const commitRes = await updateAvatar({
        storageKey: ticketRes.data.storageKey,
      });

      if (!commitRes.success) {
        setServerError(commitRes.error);
        return;
      }

      setServerError(null);
      setAvatarUploaded(true);
      toast.success("Foto profil admin berhasil diperbarui.");
      router.refresh();
    });
  }

  function onSubmit(values: UpdateAdminProfileInput) {
    setServerError(null);
    startTransition(async () => {
      const result = await updateAdminProfile(values);
      if (!result.success) {
        setServerError(result.error);
        return;
      }
      toast.success("Profil admin berhasil diperbarui.");
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-lg border border-border bg-card p-6"
      noValidate
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <UserAvatar
            userId={userId}
            name={displayName}
            hasAvatar={avatarUploaded}
            size="lg"
          />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-card-foreground">
              Profil Admin
            </h2>
            <p className="text-sm text-muted-foreground">
              Username dan email dapat diubah selama belum digunakan akun lain.
            </p>
          </div>
        </div>

        <Label className="inline-flex cursor-pointer items-center justify-center rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted">
          <span>Ganti Foto Profil (maks. 5 MB)</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            disabled={isPending}
            onChange={handleAvatarChange}
            className="sr-only"
          />
        </Label>
      </div>

      {serverError ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {serverError}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label
          htmlFor="admin-name"
          className="block text-sm font-medium text-foreground"
        >
          Nama
        </Label>
        <Input
          id="admin-name"
          type="text"
          disabled={isPending}
          {...register("name")}
        />
        {errors.name ? (
          <p className="text-xs text-destructive">{errors.name.message}</p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label
            htmlFor="admin-username"
            className="block text-sm font-medium text-foreground"
          >
            Username
          </Label>
          <Input
            id="admin-username"
            type="text"
            autoComplete="username"
            disabled={isPending}
            {...register("username")}
          />
          {errors.username ? (
            <p className="text-xs text-destructive">
              {errors.username.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label
            htmlFor="admin-email"
            className="block text-sm font-medium text-foreground"
          >
            Email
          </Label>
          <Input
            id="admin-email"
            type="email"
            autoComplete="email"
            disabled={isPending}
            {...register("email")}
          />
          {errors.email ? (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          ) : null}
        </div>
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Menyimpan..." : "Simpan Perubahan"}
      </Button>
    </form>
  );
}
