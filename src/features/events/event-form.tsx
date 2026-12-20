"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createEvent, updateEvent } from "@/features/events/actions";
import {
  createEventSchema,
  type CreateEventFormValues,
} from "@/features/events/schemas";

interface EventFormProps {
  mode: "create" | "edit";
  eventId?: string;
  minDate: string;
  initialValues?: {
    name: string;
    description: string;
    eventDate: string;
  };
}

export function EventForm({
  mode,
  eventId,
  minDate,
  initialValues,
}: EventFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateEventFormValues>({
    resolver: zodResolver(createEventSchema),
    defaultValues: {
      name: initialValues?.name ?? "",
      description: initialValues?.description ?? "",
      eventDate: initialValues?.eventDate ?? minDate,
    },
  });

  function onSubmit(values: CreateEventFormValues) {
    setServerError(null);
    startTransition(async () => {
      if (mode === "edit" && eventId) {
        const res = await updateEvent({
          eventId,
          ...values,
        });
        if (!res.success) {
          setServerError(res.error);
          return;
        }
        toast.success("Kegiatan berhasil diperbarui.");
        router.replace(`/organizer/events/${eventId}`);
        router.refresh();
        return;
      }

      const res = await createEvent(values);
      if (!res.success) {
        setServerError(res.error);
        return;
      }
      toast.success("Kegiatan berhasil dibuat.");
      router.replace(res.data.redirectTo);
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-lg border border-border bg-card p-6"
      noValidate
    >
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
          htmlFor="event-name"
          className="block text-sm font-medium text-foreground"
        >
          Nama Kegiatan
        </label>
        <input
          id="event-name"
          type="text"
          maxLength={255}
          disabled={isPending}
          placeholder="Contoh: Seminar Nasional Teknologi 2026"
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
          {...register("name")}
        />
        {errors.name ? (
          <p className="text-xs text-destructive">{errors.name.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="event-date"
          className="block text-sm font-medium text-foreground"
        >
          Tanggal Kegiatan (WIB)
        </label>
        <input
          id="event-date"
          type="date"
          min={minDate}
          disabled={isPending}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50 sm:max-w-xs"
          {...register("eventDate")}
        />
        {errors.eventDate ? (
          <p className="text-xs text-destructive">{errors.eventDate.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="event-description"
          className="block text-sm font-medium text-foreground"
        >
          Deskripsi Kegiatan
        </label>
        <textarea
          id="event-description"
          rows={5}
          disabled={isPending}
          placeholder="Jelaskan tujuan, rangkaian acara, dan kebutuhan kepanitiaan."
          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
          {...register("description")}
        />
        {errors.description ? (
          <p className="text-xs text-destructive">
            {errors.description.message}
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending
            ? "Menyimpan..."
            : mode === "edit"
              ? "Simpan Perubahan"
              : "Buat Kegiatan"}
        </Button>
      </div>
    </form>
  );
}
