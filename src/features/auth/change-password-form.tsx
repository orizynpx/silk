"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { changePassword } from "@/features/auth/actions";
import {
  changePasswordSchema,
  type ChangePasswordInput,
} from "@/features/auth/schemas";

export function ChangePasswordForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  function onSubmit(values: ChangePasswordInput) {
    setServerError(null);
    startTransition(async () => {
      const result = await changePassword(values);
      if (!result.success) {
        setServerError(result.error);
        return;
      }
      reset();
      toast.success("Kata sandi berhasil diperbarui.");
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
          Ubah Kata Sandi
        </h2>
        <p className="text-sm text-muted-foreground">
          Kata sandi baru minimal 8 karakter dengan kombinasi huruf besar, huruf
          kecil, dan angka.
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
          htmlFor="currentPassword"
          className="block text-sm font-medium text-foreground"
        >
          Kata Sandi Saat Ini
        </Label>
        <Input
          id="currentPassword"
          type="password"
          autoComplete="current-password"
          disabled={isPending}
          {...register("currentPassword")}
        />
        {errors.currentPassword ? (
          <p className="text-xs text-destructive">
            {errors.currentPassword.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor="newPassword"
          className="block text-sm font-medium text-foreground"
        >
          Kata Sandi Baru
        </Label>
        <Input
          id="newPassword"
          type="password"
          autoComplete="new-password"
          disabled={isPending}
          {...register("newPassword")}
        />
        {errors.newPassword ? (
          <p className="text-xs text-destructive">
            {errors.newPassword.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor="confirmPassword"
          className="block text-sm font-medium text-foreground"
        >
          Konfirmasi Kata Sandi Baru
        </Label>
        <Input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          disabled={isPending}
          {...register("confirmPassword")}
        />
        {errors.confirmPassword ? (
          <p className="text-xs text-destructive">
            {errors.confirmPassword.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Menyimpan..." : "Simpan Kata Sandi"}
      </Button>
    </form>
  );
}
