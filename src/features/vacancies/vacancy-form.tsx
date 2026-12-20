"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { VacancyStatus } from "@prisma/client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  createVacancy,
  deleteVacancy,
  updateVacancy,
} from "@/features/vacancies/actions";
import {
  createVacancySchema,
  type CreateVacancyFormValues,
} from "@/features/vacancies/schemas";

interface VacancyFormProps {
  mode: "create" | "edit";
  eventId: string;
  vacancyId?: string;
  initialValues?: {
    division: string;
    description: string;
    status: VacancyStatus;
    skillTags: string[];
  };
}

export function VacancyForm({
  mode,
  eventId,
  vacancyId,
  initialValues,
}: VacancyFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>(initialValues?.skillTags ?? []);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CreateVacancyFormValues>({
    resolver: zodResolver(createVacancySchema),
    defaultValues: {
      eventId,
      division: initialValues?.division ?? "",
      description: initialValues?.description ?? "",
      status: initialValues?.status ?? VacancyStatus.OPEN,
      skillTags: initialValues?.skillTags ?? [],
    },
  });

  function addTag() {
    const trimmed = tagInput.trim();
    if (!trimmed) return;
    if (trimmed.length > 50) {
      setServerError("Nama skill maksimal 50 karakter.");
      return;
    }
    const normalized = trimmed.toLowerCase();
    if (!tags.some((t) => t.toLowerCase() === normalized)) {
      const next = [...tags, trimmed];
      setTags(next);
      setValue("skillTags", next);
    }
    setTagInput("");
    setServerError(null);
  }

  function removeTag(tagToRemove: string) {
    const next = tags.filter((t) => t !== tagToRemove);
    setTags(next);
    setValue("skillTags", next);
  }

  function onSubmit(values: CreateVacancyFormValues) {
    setServerError(null);
    startTransition(async () => {
      if (mode === "edit" && vacancyId) {
        const res = await updateVacancy({
          vacancyId,
          division: values.division,
          description: values.description,
          status: values.status ?? VacancyStatus.OPEN,
          skillTags: tags,
        });
        if (!res.success) {
          setServerError(res.error);
          return;
        }
        toast.success("Lowongan berhasil diperbarui.");
        router.replace(`/organizer/events/${eventId}`);
        router.refresh();
        return;
      }

      const res = await createVacancy({
        eventId,
        division: values.division,
        description: values.description,
        status: values.status ?? VacancyStatus.OPEN,
        skillTags: tags,
      });
      if (!res.success) {
        setServerError(res.error);
        return;
      }
      toast.success("Lowongan berhasil ditambahkan.");
      router.replace(`/organizer/events/${eventId}`);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!vacancyId) return;
    startTransition(async () => {
      const res = await deleteVacancy({ vacancyId, confirmation: true });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Lowongan berhasil dihapus.");
      router.replace(res.data.redirectTo);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4 rounded-lg border border-border bg-card p-6"
        noValidate
      >
        <input type="hidden" {...register("eventId")} />

        {serverError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {serverError}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="vacancy-division"
              className="block text-sm font-medium text-foreground"
            >
              Divisi
            </label>
            <input
              id="vacancy-division"
              type="text"
              maxLength={50}
              disabled={isPending}
              placeholder="Contoh: Desain & Dokumentasi"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              {...register("division")}
            />
            {errors.division ? (
              <p className="text-xs text-destructive">
                {errors.division.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="vacancy-status"
              className="block text-sm font-medium text-foreground"
            >
              Status Pendaftaran
            </label>
            <select
              id="vacancy-status"
              disabled={isPending}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              {...register("status")}
            >
              <option value={VacancyStatus.OPEN}>Dibuka (OPEN)</option>
              <option value={VacancyStatus.CLOSED}>Ditutup (CLOSED)</option>
            </select>
            {errors.status ? (
              <p className="text-xs text-destructive">
                {errors.status.message}
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="vacancy-description"
            className="block text-sm font-medium text-foreground"
          >
            Deskripsi &amp; Tugas Divisi
          </label>
          <textarea
            id="vacancy-description"
            rows={5}
            disabled={isPending}
            placeholder="Jelaskan tanggung jawab, kualifikasi, dan ekspektasi untuk divisi ini."
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
            {...register("description")}
          />
          {errors.description ? (
            <p className="text-xs text-destructive">
              {errors.description.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="vacancy-skill-input"
            className="block text-sm font-medium text-foreground"
          >
            Skill yang Dibutuhkan (Opsional)
          </label>
          <div className="flex gap-2">
            <input
              id="vacancy-skill-input"
              type="text"
              maxLength={50}
              value={tagInput}
              disabled={isPending}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTag();
                }
              }}
              placeholder="Ketik skill lalu tekan Tambah (maks. 50 karakter)"
              className="flex h-9 flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isPending}
              onClick={addTag}
            >
              Tambah
            </Button>
          </div>

          {tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground"
                >
                  {tag}
                  <button
                    type="button"
                    aria-label={`Hapus skill ${tag}`}
                    onClick={() => removeTag(tag)}
                    className="rounded-full p-0.5 hover:bg-muted"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Tidak ada skill khusus yang dibutuhkan jika dikosongkan.
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" disabled={isPending}>
            {isPending
              ? "Menyimpan..."
              : mode === "edit"
                ? "Simpan Perubahan"
                : "Simpan Lowongan"}
          </Button>
        </div>
      </form>

      {mode === "edit" && vacancyId ? (
        <section className="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-destructive">
                Hapus Lowongan
              </h2>
              <p className="text-xs text-muted-foreground">
                Menghapus lowongan akan menghapus semua lamaran dan lampiran
                terkait secara permanen.
              </p>
            </div>
            {!confirmDelete ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setConfirmDelete(true)}
              >
                Hapus Lowongan
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={isPending}
                  onClick={handleDelete}
                >
                  {isPending ? "Menghapus..." : "Ya, Hapus Permanen"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={() => setConfirmDelete(false)}
                >
                  Batal
                </Button>
              </div>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
