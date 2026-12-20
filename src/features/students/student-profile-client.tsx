"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { createUploadTicket, updateAvatar } from "@/features/files/actions";
import { addUserSkill, removeUserSkill } from "@/features/skills/actions";
import {
  SkillSelector,
  type SelectedSkillTag,
} from "@/features/skills/skill-selector";
import {
  createExperience,
  deleteExperience,
  updateExperience,
  updateStudentProfile,
} from "@/features/students/actions";
import {
  createExperienceSchema,
  updateStudentProfileSchema,
  type CreateExperienceFormValues,
  type UpdateStudentProfileFormValues,
} from "@/features/students/profile-schemas";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export interface StudentExperienceItem {
  id: string;
  title: string;
  description: string;
}

interface StudentProfileClientProps {
  userId: string;
  name: string;
  username: string;
  email: string | null;
  hasAvatar: boolean;
  nim: string;
  faculty: string;
  studyProgram: string;
  entryYear: number | null;
  bio: string | null;
  skills: readonly SelectedSkillTag[];
  experiences: readonly StudentExperienceItem[];
}

export function StudentProfileClient({
  userId,
  name,
  username,
  email,
  hasAvatar,
  nim,
  faculty,
  studyProgram,
  entryYear,
  bio,
  skills: initialSkills,
  experiences,
}: StudentProfileClientProps) {
  const router = useRouter();
  const [avatarUploaded, setAvatarUploaded] = useState(hasAvatar);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [skills, setSkills] = useState<SelectedSkillTag[]>([...initialSkills]);
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateStudentProfileFormValues>({
    resolver: zodResolver(updateStudentProfileSchema),
    defaultValues: {
      username,
      email: email ?? "",
      entryYear: entryYear ? String(entryYear) : "",
      bio: bio ?? "",
    },
  });

  const expForm = useForm<CreateExperienceFormValues>({
    resolver: zodResolver(createExperienceSchema),
    defaultValues: {
      title: "",
      description: "",
    },
  });

  function handleAvatarChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    startTransition(async () => {
      const ticketRes = await createUploadTicket({
        purpose: "avatar",
        filename: file.name,
        size: file.size,
        mimeType: file.type || "image/jpeg",
      });

      if (!ticketRes.success) {
        toast.error(ticketRes.error);
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .uploadToSignedUrl(
          ticketRes.data.storageKey,
          ticketRes.data.token,
          file,
          { contentType: file.type || "image/jpeg" }
        );

      if (uploadError) {
        toast.error("Gagal mengunggah foto profil.");
        return;
      }

      const commitRes = await updateAvatar({
        storageKey: ticketRes.data.storageKey,
      });

      if (!commitRes.success) {
        toast.error(commitRes.error);
        return;
      }

      setAvatarUploaded(true);
      toast.success("Foto profil berhasil diperbarui.");
      router.refresh();
    });
  }

  function onSubmitProfile(values: UpdateStudentProfileFormValues) {
    setProfileError(null);
    startTransition(async () => {
      const res = await updateStudentProfile(values);
      if (!res.success) {
        setProfileError(res.error);
        return;
      }
      toast.success("Profil mahasiswa berhasil diperbarui.");
      router.refresh();
    });
  }

  async function handleAddSkill(input: { skillId?: string; name: string }) {
    const res = await addUserSkill(input);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    setSkills((prev) =>
      prev.some((s) => s.id === res.data.id) ? prev : [...prev, res.data]
    );
    toast.success(`Skill "${res.data.name}" ditambahkan.`);
    router.refresh();
  }

  async function handleRemoveSkill(skillId: string) {
    const res = await removeUserSkill({ skillId });
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    setSkills((prev) => prev.filter((s) => s.id !== skillId));
    toast.success("Skill dihapus dari profil.");
    router.refresh();
  }

  function onSubmitNewExperience(values: CreateExperienceFormValues) {
    startTransition(async () => {
      const res = await createExperience(values);
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      expForm.reset();
      toast.success("Pengalaman berhasil ditambahkan.");
      router.refresh();
    });
  }

  function startEditExperience(exp: StudentExperienceItem) {
    setEditingExpId(exp.id);
    setEditTitle(exp.title);
    setEditDescription(exp.description);
  }

  function handleSaveExperience(experienceId: string) {
    startTransition(async () => {
      const res = await updateExperience({
        experienceId,
        title: editTitle,
        description: editDescription,
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      setEditingExpId(null);
      toast.success("Pengalaman berhasil diperbarui.");
      router.refresh();
    });
  }

  function handleDeleteExperience(experienceId: string) {
    startTransition(async () => {
      const res = await deleteExperience({ experienceId });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Pengalaman dihapus.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-lg border border-border bg-card p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <UserAvatar
              userId={userId}
              name={name}
              hasAvatar={avatarUploaded}
              size="lg"
            />
            <div>
              <h2 className="text-lg font-semibold text-card-foreground">
                {name}
              </h2>
              <p className="font-mono text-xs text-muted-foreground">
                NIM {nim} &middot; {studyProgram}, {faculty}
              </p>
              <Link
                href={`/portfolio/${username}`}
                className="mt-1 inline-block text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Lihat Portofolio Saya
              </Link>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center justify-center rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted">
            <span>Ganti Foto Profil (maks. 5 MB)</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={isPending}
              onChange={handleAvatarChange}
              className="sr-only"
            />
          </label>
        </div>

        <form
          onSubmit={handleSubmit(onSubmitProfile)}
          className="space-y-4 border-t border-border pt-4"
          noValidate
        >
          <p className="text-xs text-muted-foreground">
            Data akademik (Nama, NIM, Fakultas, Program Studi) disinkronkan dari
            kampus dan bersifat hanya baca.
          </p>

          {profileError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              {profileError}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="student-username"
                className="block text-sm font-medium text-foreground"
              >
                Username Masuk
              </label>
              <input
                id="student-username"
                type="text"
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
                htmlFor="student-email"
                className="block text-sm font-medium text-foreground"
              >
                Email (Opsional)
              </label>
              <input
                id="student-email"
                type="email"
                disabled={isPending}
                placeholder="nama@student.ulm.ac.id"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
                {...register("email")}
              />
              {errors.email ? (
                <p className="text-xs text-destructive">
                  {errors.email.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5 sm:max-w-xs">
            <label
              htmlFor="student-entry-year"
              className="block text-sm font-medium text-foreground"
            >
              Tahun Masuk / Angkatan
            </label>
            <input
              id="student-entry-year"
              type="text"
              inputMode="numeric"
              maxLength={4}
              placeholder="2024"
              disabled={isPending}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              {...register("entryYear")}
            />
            {errors.entryYear ? (
              <p className="text-xs text-destructive">
                {errors.entryYear.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="student-bio"
              className="block text-sm font-medium text-foreground"
            >
              Bio Singkat
            </label>
            <textarea
              id="student-bio"
              rows={3}
              disabled={isPending}
              placeholder="Ceritakan minat kepanitiaan dan keahlian utama kamu."
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              {...register("bio")}
            />
            {errors.bio ? (
              <p className="text-xs text-destructive">{errors.bio.message}</p>
            ) : null}
          </div>

          <Button type="submit" disabled={isPending}>
            {isPending ? "Menyimpan..." : "Simpan Profil Mahasiswa"}
          </Button>
        </form>
      </section>

      <section className="space-y-3 rounded-lg border border-border bg-card p-6">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-card-foreground">
            Keahlian (Skill)
          </h2>
          <p className="text-sm text-muted-foreground">
            Tambahkan tag skill untuk mendapatkan rekomendasi lowongan yang
            sesuai.
          </p>
        </div>

        <SkillSelector
          selectedSkills={skills}
          onAddSkill={handleAddSkill}
          onRemoveSkill={handleRemoveSkill}
          disabled={isPending}
        />
      </section>

      <section className="space-y-4 rounded-lg border border-border bg-card p-6">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-card-foreground">
            Pengalaman Kepanitiaan &amp; Organisasi
          </h2>
          <p className="text-sm text-muted-foreground">
            Pengalaman yang ditambahkan akan tampil pada portofolio kamu.
          </p>
        </div>

        <form
          onSubmit={expForm.handleSubmit(onSubmitNewExperience)}
          className="space-y-3 rounded-md border border-border bg-muted/30 p-4"
          noValidate
        >
          <div className="space-y-1">
            <label
              htmlFor="exp-title"
              className="block text-xs font-medium text-foreground"
            >
              Judul Pengalaman (maks. 100 karakter)
            </label>
            <input
              id="exp-title"
              type="text"
              maxLength={100}
              disabled={isPending}
              placeholder="Contoh: Koordinator Divisi Acara — Tech Fest 2025"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              {...expForm.register("title")}
            />
            {expForm.formState.errors.title ? (
              <p className="text-xs text-destructive">
                {expForm.formState.errors.title.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label
              htmlFor="exp-description"
              className="block text-xs font-medium text-foreground"
            >
              Deskripsi
            </label>
            <textarea
              id="exp-description"
              rows={3}
              disabled={isPending}
              placeholder="Jelaskan peran dan kontribusi kamu."
              className="flex w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              {...expForm.register("description")}
            />
            {expForm.formState.errors.description ? (
              <p className="text-xs text-destructive">
                {expForm.formState.errors.description.message}
              </p>
            ) : null}
          </div>

          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Menyimpan..." : "Tambah Pengalaman"}
          </Button>
        </form>

        {experiences.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Belum ada pengalaman yang dicatat.
          </p>
        ) : (
          <div className="space-y-3">
            {experiences.map((exp) =>
              editingExpId === exp.id ? (
                <div
                  key={exp.id}
                  className="space-y-3 rounded-md border border-border p-4"
                >
                  <input
                    type="text"
                    maxLength={100}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    disabled={isPending}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                  />
                  <textarea
                    rows={3}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    disabled={isPending}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="xs"
                      disabled={isPending}
                      onClick={() => handleSaveExperience(exp.id)}
                    >
                      Simpan
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => setEditingExpId(null)}
                    >
                      Batal
                    </Button>
                  </div>
                </div>
              ) : (
                <article
                  key={exp.id}
                  className="flex flex-col justify-between gap-2 rounded-md border border-border p-4 sm:flex-row sm:items-start"
                >
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-foreground">
                      {exp.title}
                    </h3>
                    <p className="whitespace-pre-line text-sm text-muted-foreground">
                      {exp.description}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => startEditExperience(exp)}
                    >
                      Ubah
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="destructive"
                      disabled={isPending}
                      onClick={() => handleDeleteExperience(exp.id)}
                    >
                      Hapus
                    </Button>
                  </div>
                </article>
              )
            )}
          </div>
        )}
      </section>
    </div>
  );
}
