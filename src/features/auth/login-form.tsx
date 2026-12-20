"use client";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { login } from "@/features/auth/actions";
import { loginSchema, type LoginInput } from "@/features/auth/schemas";

interface LoginFormProps {
  blockedReason?: string;
  notice?: string;
}

export function LoginForm({ blockedReason, notice }: LoginFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: "",
      password: "",
    },
  });

  function onSubmit(values: LoginInput) {
    setServerError(null);
    startTransition(async () => {
      const result = await login(values);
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
          Masuk ke SILK ULM
        </h1>
        <p className="text-sm text-muted-foreground">
          Gunakan NIM, username, atau email yang terdaftar.
        </p>
      </div>

      {blockedReason ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          Akun dinonaktifkan oleh administrator. Alasan: {blockedReason}
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground"
        >
          {notice}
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

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label
            htmlFor="identifier"
            className="block text-sm font-medium text-foreground"
          >
            Username/Email
          </Label>
          <Input
            id="identifier"
            type="text"
            autoComplete="username"
            placeholder="NIM, username, atau email"
            disabled={isPending}
            {...register("identifier")}
          />
          {errors.identifier ? (
            <p className="text-xs text-destructive">
              {errors.identifier.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="password"
            className="block text-sm font-medium text-foreground"
          >
            Kata Sandi
          </Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="Masukkan kata sandi"
            disabled={isPending}
            {...register("password")}
          />
          {errors.password ? (
            <p className="text-xs text-destructive">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? "Memproses..." : "Masuk"}
        </Button>
      </form>

      <div className="space-y-2 border-t border-border pt-4 text-center text-sm text-muted-foreground">
        <p>Lupa kata sandi? Hubungi admin.</p>
        <p>
          Mewakili organisasi kampus?{" "}
          <Link
            href="/register/organization"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Daftar Organisasi
          </Link>
        </p>
      </div>
    </Card>
  );
}
