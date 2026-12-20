"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ApplicationStatus, InterviewFormat } from "@prisma/client";
import { useForm, useWatch } from "react-hook-form";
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
        <label
          htmlFor="eval-status"
          className="block text-sm font-medium text-foreground"
        >
          Status Lamaran
        </label>
        <select
          id="eval-status"
          disabled={isPending}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
          {...register("status")}
        >
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {APPLICATION_STATUS_LABELS[st]}
            </option>
          ))}
        </select>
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
              <label
                htmlFor="eval-interview-at"
                className="block text-sm font-medium text-foreground"
              >
                Tanggal &amp; Waktu
              </label>
              <input
                id="eval-interview-at"
                type="datetime-local"
                disabled={isPending}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
                {...register("interviewScheduledAt")}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="eval-interview-tz"
                className="block text-sm font-medium text-foreground"
              >
                Zona Waktu
              </label>
              <select
                id="eval-interview-tz"
                disabled={isPending}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
                {...register("interviewTimezone")}
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="eval-interview-format"
                className="block text-sm font-medium text-foreground"
              >
                Format Wawancara
              </label>
              <select
                id="eval-interview-format"
                disabled={isPending}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
                {...register("interviewFormat")}
              >
                <option value="">Pilih format...</option>
                <option value={InterviewFormat.online}>
                  {INTERVIEW_FORMAT_LABELS.online}
                </option>
                <option value={InterviewFormat.offline}>
                  {INTERVIEW_FORMAT_LABELS.offline}
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="eval-interview-location"
                className="block text-sm font-medium text-foreground"
              >
                Lokasi / Tautan Rapat
              </label>
              <input
                id="eval-interview-location"
                type="text"
                maxLength={2083}
                disabled={isPending}
                placeholder="https://meet.google.com/... atau Gedung A Ruang 201"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
                {...register("interviewLocation")}
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="eval-feedback"
          className="block text-sm font-medium text-foreground"
        >
          Catatan / Feedback untuk Pelamar (Opsional)
        </label>
        <textarea
          id="eval-feedback"
          rows={4}
          disabled={isPending}
          placeholder="Berikan catatan atau masukan yang jelas kepada pelamar."
          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
          {...register("feedback")}
        />
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Menyimpan..." : "Simpan Evaluasi"}
      </Button>
    </form>
  );
}
