"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { updateAdminProfile } from "@/features/auth/actions";
import {
  updateAdminProfileSchema,
  type UpdateAdminProfileInput,
} from "@/features/auth/schemas";

interface AdminProfileFormProps {
  initialName: string;
  username: string;
  email: string | null;
}

export function AdminProfileForm({
  initialName,
  username,
  email,
}: AdminProfileFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateAdminProfileInput>({
    resolver: zodResolver(updateAdminProfileSchema),
    defaultValues: {
      name: initialName,
    },
  });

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
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-card-foreground">
          Profil Admin
        </h2>
        <p className="text-sm text-muted-foreground">
          Username dan email admin bersifat tetap dan tidak dapat diubah sendiri.
        </p>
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
            className="block text-sm font-medium text-muted-foreground"
          >
            Username (hanya baca)
          </Label>
          <Input
            id="admin-username"
            type="text"
            value={username}
            readOnly
            disabled className="bg-muted text-muted-foreground"
          />
        </div>
        <div className="space-y-1.5">
          <Label
            htmlFor="admin-email"
            className="block text-sm font-medium text-muted-foreground"
          >
            Email (hanya baca)
          </Label>
          <Input
            id="admin-email"
            type="email"
            value={email ?? "-"}
            readOnly
            disabled className="bg-muted text-muted-foreground"
          />
        </div>
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Menyimpan..." : "Simpan Perubahan"}
      </Button>
    </form>
  );
}
