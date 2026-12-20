"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { FieldSelect } from "@/components/ui/field-select";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ApplicationStatus, InterviewFormat } from "@prisma/client";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  APPLICATION_STATUS_LABELS,
  INTERVIEW_FORMAT_LABELS,
} from "@/lib/copy";
import { DEFAULT_TIMEZONE } from "@/lib/datetime";
import { updateApplicationEvaluation } from "@/features/applications/actions";
import {
  updateApplicationEvaluationSchema,
  type UpdateApplicationEvaluationFormValues,
} from "@/features/applications/schemas";

const STATUS_OPTIONS: readonly ApplicationStatus[] = [
  ApplicationStatus.pending,
  ApplicationStatus.interviewing,
  ApplicationStatus.accepted,
  ApplicationStatus.rejected,
];

const STATUS_SELECT_OPTIONS = STATUS_OPTIONS.map((st) => ({
  value: st,
  label: APPLICATION_STATUS_LABELS[st],
}));

const INTERVIEW_FORMAT_OPTIONS = Object.values(InterviewFormat).map((fmt) => ({
  value: fmt,
  label: INTERVIEW_FORMAT_LABELS[fmt],
}));

const TIMEZONE_OPTIONS = [
  { value: "Asia/Jakarta", label: "WIB (Asia/Jakarta)" },
  { value: "Asia/Makassar", label: "WITA (Asia/Makassar)" },
  { value: "Asia/Jayapura", label: "WIT (Asia/Jayapura)" },
] as const;

interface EvaluationFormProps {
  applicationId: string;
  initialStatus: ApplicationStatus;
  initialFeedback: string | null;
  initialInterviewScheduledAt: string;
  initialInterviewTimezone: string | null;
  initialInterviewFormat: InterviewFormat | null;
  initialInterviewLocation: string | null;
}

export function EvaluationForm({
  applicationId,
  initialStatus,
  initialFeedback,
  initialInterviewScheduledAt,
  initialInterviewTimezone,
  initialInterviewFormat,
  initialInterviewLocation,
}: EvaluationFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<UpdateApplicationEvaluationFormValues>({
    resolver: zodResolver(updateApplicationEvaluationSchema),
    defaultValues: {
      applicationId,
      status: initialStatus,
      feedback: initialFeedback ?? "",
      interviewScheduledAt: initialInterviewScheduledAt,
      interviewTimezone: initialInterviewTimezone ?? DEFAULT_TIMEZONE,
      interviewFormat: initialInterviewFormat ?? "",
      interviewLocation: initialInterviewLocation ?? "",
    },
  });

  const watchedStatus = useWatch({ control, name: "status" });
  const isInterviewing = watchedStatus === ApplicationStatus.interviewing;

  function onSubmit(values: UpdateApplicationEvaluationFormValues) {
    setServerError(null);
    startTransition(async () => {
      const res = await updateApplicationEvaluation(values);
      if (!res.success) {
        setServerError(res.error);
        return;
      }
      toast.success("Evaluasi lamaran berhasil disimpan.");
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-lg border border-border bg-card p-6"
      noValidate
    >
      <input type="hidden" {...register("applicationId")} />

      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-card-foreground">
          Evaluasi &amp; Jadwal Wawancara
        </h2>
        <p className="text-xs text-muted-foreground">
          Catatan evaluasi akan terlihat oleh pelamar. Mengubah status keluar
          dari Wawancara akan menghapus jadwal wawancara secara otomatis.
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

      <div className="space-y-1.5 sm:max-w-xs">
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <FieldSelect
              id="eval-status"
              label="Status Lamaran"
              name={field.name}
              value={field.value}
              onValueChange={field.onChange}
              options={STATUS_SELECT_OPTIONS}
              disabled={isPending}
            />
          )}
        />
        {errors.status ? (
          <p className="text-xs text-destructive">{errors.status.message}</p>
        ) : null}
      </div>

      {isInterviewing ? (
        <div className="space-y-4 rounded-md border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-900 dark:bg-blue-950/20">
          <p className="text-sm font-semibold text-foreground">
            Detail Wawancara (Wajib diisi)
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label
                htmlFor="eval-interview-at"
                className="block text-sm font-medium text-foreground"
              >
                Tanggal &amp; Waktu
              </Label>
              <Input
                id="eval-interview-at"
                type="datetime-local"
                disabled={isPending}
                {...register("interviewScheduledAt")}
              />
            </div>

            <Controller
              control={control}
              name="interviewTimezone"
              render={({ field }) => (
                <FieldSelect
                  id="eval-interview-tz"
                  label="Zona Waktu"
                  name={field.name}
                  value={field.value}
                  onValueChange={field.onChange}
                  options={TIMEZONE_OPTIONS}
                  disabled={isPending}
                />
              )}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={control}
              name="interviewFormat"
              render={({ field }) => (
                <FieldSelect
                  id="eval-interview-format"
                  label="Format Wawancara"
                  name={field.name}
                  value={field.value || null}
                  onValueChange={field.onChange}
                  options={INTERVIEW_FORMAT_OPTIONS}
                  placeholder="Pilih format..."
                  disabled={isPending}
                />
              )}
            />

            <div className="space-y-1.5">
              <Label
                htmlFor="eval-interview-location"
                className="block text-sm font-medium text-foreground"
              >
                Lokasi / Tautan Rapat
              </Label>
              <Input
                id="eval-interview-location"
                type="text"
                maxLength={2083}
                disabled={isPending}
                placeholder="https://meet.google.com/... atau Gedung A Ruang 201"
                {...register("interviewLocation")}
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label
          htmlFor="eval-feedback"
          className="block text-sm font-medium text-foreground"
        >
          Catatan / Feedback untuk Pelamar (Opsional)
        </Label>
        <Textarea
          id="eval-feedback"
          rows={4}
          disabled={isPending}
          placeholder="Berikan catatan atau masukan yang jelas kepada pelamar."
          {...register("feedback")}
        />
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Menyimpan..." : "Simpan Evaluasi"}
      </Button>
    </form>
  );
}
