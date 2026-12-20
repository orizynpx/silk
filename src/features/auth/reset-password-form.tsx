"use client";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { setPasswordFromToken } from "@/features/auth/actions";
import {
  setPasswordFromTokenSchema,
  type SetPasswordFromTokenInput,
} from "@/features/auth/schemas";

interface ResetPasswordFormProps {
  token: string;
}

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SetPasswordFromTokenInput>({
    resolver: zodResolver(setPasswordFromTokenSchema),
    defaultValues: {
      token,
      password: "",
      confirmPassword: "",
    },
  });

  function onSubmit(values: SetPasswordFromTokenInput) {
    setServerError(null);
    startTransition(async () => {
      const result = await setPasswordFromToken(values);
      if (!result.success) {
        setServerError(result.error);
        return;
      }
      router.replace(result.data.redirectTo);
      router.refresh();
    });
  }

  return (
    <Card className="w-full max-w-md p-6 sm:p-8 gap-6">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-card-foreground">
          Atur Kata Sandi Baru
        </h1>
        <p className="text-sm text-muted-foreground">
          Gunakan minimal 8 karakter dengan kombinasi huruf besar, huruf kecil,
          dan angka.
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

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <input type="hidden" {...register("token")} />

        <div className="space-y-1.5">
          <Label
            htmlFor="password"
            className="block text-sm font-medium text-foreground"
          >
            Kata Sandi Baru
          </Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            disabled={isPending}
            {...register("password")}
          />
          {errors.password ? (
            <p className="text-xs text-destructive">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="confirmPassword"
            className="block text-sm font-medium text-foreground"
          >
            Konfirmasi Kata Sandi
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

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? "Menyimpan..." : "Simpan Kata Sandi & Masuk"}
        </Button>
      </form>
    </Card>
  );
}
