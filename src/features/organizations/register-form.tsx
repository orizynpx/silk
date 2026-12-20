"use client";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { FieldSelect } from "@/components/ui/field-select";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { OrganizationLevel } from "@prisma/client";
import { Controller, useForm } from "react-hook-form";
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

const LEVEL_SELECT_OPTIONS = LEVEL_OPTIONS.map((lvl) => ({
  value: lvl,
  label: ORGANIZATION_LEVEL_LABELS[lvl],
}));

export function RegisterOrganizationForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    control,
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
    <Card className="w-full max-w-lg p-6 sm:p-8 gap-6">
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
          <Label
            htmlFor="org-name"
            className="block text-sm font-medium text-foreground"
          >
            Nama Organisasi
          </Label>
          <Input
            id="org-name"
            type="text"
            placeholder="Contoh: HMTI ULM"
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
              htmlFor="org-username"
              className="block text-sm font-medium text-foreground"
            >
              Username
            </Label>
            <Input
              id="org-username"
              type="text"
              autoComplete="username"
              placeholder="hmti_ulm"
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
              htmlFor="org-email"
              className="block text-sm font-medium text-foreground"
            >
              Email
            </Label>
            <Input
              id="org-email"
              type="email"
              autoComplete="email"
              placeholder="hmti@ulm.ac.id"
              disabled={isPending}
              {...register("email")}
            />
            {errors.email ? (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <Controller
            control={control}
            name="level"
            render={({ field }) => (
              <FieldSelect
                id="org-level"
                label="Tingkat Organisasi"
                name={field.name}
                value={field.value}
                onValueChange={field.onChange}
                options={LEVEL_SELECT_OPTIONS}
                disabled={isPending}
              />
            )}
          />
          {errors.level ? (
            <p className="text-xs text-destructive">{errors.level.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="org-description"
            className="block text-sm font-medium text-foreground"
          >
            Deskripsi (Opsional)
          </Label>
          <Textarea
            id="org-description"
            rows={3}
            placeholder="Gambaran singkat organisasi kamu"
            disabled={isPending}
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
            <Label
              htmlFor="org-password"
              className="block text-sm font-medium text-foreground"
            >
              Kata Sandi
            </Label>
            <Input
              id="org-password"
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
              htmlFor="org-confirm-password"
              className="block text-sm font-medium text-foreground"
            >
              Konfirmasi Kata Sandi
            </Label>
            <Input
              id="org-confirm-password"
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
    </Card>
  );
}
