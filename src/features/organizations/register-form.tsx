"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { OrganizationLevel } from "@prisma/client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { registerOrganization } from "@/features/auth/actions";
import {
  ORGANIZATION_LEVEL_LABELS,
  registerOrganizationSchema,
  type RegisterOrganizationFormValues,
} from "@/features/organizations/schemas";

const LEVEL_OPTIONS: readonly OrganizationLevel[] = [
  OrganizationLevel.study_program,
  OrganizationLevel.faculty,
  OrganizationLevel.university,
];

export function RegisterOrganizationForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterOrganizationFormValues>({
    resolver: zodResolver(registerOrganizationSchema),
    defaultValues: {
      name: "",
      username: "",
      email: "",
      password: "",
      confirmPassword: "",
      level: OrganizationLevel.study_program,
      description: "",
    },
  });

  function onSubmit(values: RegisterOrganizationFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await registerOrganization(values);
      if (!result.success) {
        setServerError(result.error);
        return;
      }
      router.replace(result.data.redirectTo);
      router.refresh();
    });
  }

  return (
    <div className="w-full max-w-lg space-y-6 rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-card-foreground">
          Daftar Akun Organisasi
        </h1>
        <p className="text-sm text-muted-foreground">
          Akun organisasi baru akan berstatus menunggu verifikasi admin sebelum
          dapat membuat kegiatan.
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
        <div className="space-y-1.5">
          <label
            htmlFor="org-name"
            className="block text-sm font-medium text-foreground"
          >
            Nama Organisasi
          </label>
          <input
            id="org-name"
            type="text"
            placeholder="Contoh: HMTI ULM"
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
              htmlFor="org-username"
              className="block text-sm font-medium text-foreground"
            >
              Username
            </label>
            <input
              id="org-username"
              type="text"
              autoComplete="username"
              placeholder="hmti_ulm"
              disabled={isPending}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              {...register("username")}
            />
            {errors.username ? (
              <p className="text-xs text-destructive">
                {errors.username.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="org-email"
              className="block text-sm font-medium text-foreground"
            >
              Email
            </label>
            <input
              id="org-email"
              type="email"
              autoComplete="email"
              placeholder="hmti@ulm.ac.id"
              disabled={isPending}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              {...register("email")}
            />
            {errors.email ? (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="org-level"
            className="block text-sm font-medium text-foreground"
          >
            Tingkat Organisasi
          </label>
          <select
            id="org-level"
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
            htmlFor="org-description"
            className="block text-sm font-medium text-foreground"
          >
            Deskripsi (Opsional)
          </label>
          <textarea
            id="org-description"
            rows={3}
            placeholder="Gambaran singkat organisasi kamu"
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="org-password"
              className="block text-sm font-medium text-foreground"
            >
              Kata Sandi
            </label>
            <input
              id="org-password"
              type="password"
              autoComplete="new-password"
              disabled={isPending}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              {...register("password")}
            />
            {errors.password ? (
              <p className="text-xs text-destructive">
                {errors.password.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="org-confirm-password"
              className="block text-sm font-medium text-foreground"
            >
              Konfirmasi Kata Sandi
            </label>
            <input
              id="org-confirm-password"
              type="password"
              autoComplete="new-password"
              disabled={isPending}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              {...register("confirmPassword")}
            />
            {errors.confirmPassword ? (
              <p className="text-xs text-destructive">
                {errors.confirmPassword.message}
              </p>
            ) : null}
          </div>
        </div>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? "Mendaftarkan..." : "Daftar Organisasi"}
        </Button>
      </form>

      <div className="border-t border-border pt-4 text-center text-sm text-muted-foreground">
        Sudah punya akun?{" "}
        <Link
          href="/login"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Masuk
        </Link>
      </div>
    </div>
  );
}
