import Link from "next/link";
import { Suspense } from "react";
import { ApplicationStatus, Role, VacancyStatus } from "@prisma/client";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { OfficialBadge } from "@/components/shared/official-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireRole } from "@/lib/auth/dal";
import { COMMON_COPY, INTERVIEW_FORMAT_LABELS } from "@/lib/copy";
import {
  formatCalendarDateId,
  formatDateTimeId,
  isDateOnOrAfterJakartaToday,
} from "@/lib/datetime";
import { isSafeHttpUrl } from "@/lib/domain/interview";
import { cn } from "@/lib/utils";
import { uuidSchema } from "@/lib/validation";
import { ApplicationForm } from "@/features/applications/application-form";
import { getStudentVacancyDetail } from "@/features/vacancies/queries";

interface VacancyDetailPageProps {
  params: Promise<{ vacancyId: string }>;
}

async function VacancyDetailContent({ params }: VacancyDetailPageProps) {
  const user = await requireRole([Role.student]);
  const { vacancyId } = await params;

  if (!uuidSchema.safeParse(vacancyId).success) {
    notFound();
  }

  const detail = await getStudentVacancyDetail(vacancyId, user.id);
  if (!detail) {
    notFound();
  }

  const eventDateValid = isDateOnOrAfterJakartaToday(detail.event.eventDate);
  const canApply =
    !detail.existingApplication &&
    detail.status === VacancyStatus.OPEN &&
    eventDateValid &&
    !detail.isViewerOrganizer;

  return (
    <AppShell
      user={{
        name: user.name,
        role: user.role,
        organizesAnyEvent: user.organizesAnyEvent,
      }}
    >
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/student/explore"
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            &larr; Kembali ke Eksplorasi
          </Link>
        </div>

        <article className="space-y-5 rounded-xl border border-border bg-card p-6">
          <div className="space-y-2 border-b border-border pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-card-foreground">
                {detail.division}
              </h1>
              <StatusBadge status={detail.status} kind="vacancy" />
              <OfficialBadge official={detail.event.official} />
              {detail.recommended ? (
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {COMMON_COPY.recommendedBadge}
                </span>
              ) : null}
            </div>
            <p className="text-base font-medium text-foreground">
              {detail.event.name}
            </p>
            <p className="text-sm text-muted-foreground">
              Penyelenggara: {detail.event.organizerName} &middot; Tanggal
              kegiatan: {formatCalendarDateId(detail.event.eventDate)}
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-card-foreground">
              Deskripsi Lowongan
            </h2>
            <p className="whitespace-pre-line text-sm text-muted-foreground">
              {detail.description}
            </p>
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-card-foreground">
                Skill yang Dibutuhkan
              </h2>
              {detail.requiredCount > 0 ? (
                <span className="text-xs font-medium text-muted-foreground">
                  Cocok {detail.matchedCount}/{detail.requiredCount} skill
                </span>
              ) : null}
            </div>

            {detail.requiredSkills.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {detail.requiredSkills.map((skill) => (
                  <span
                    key={skill.id}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                      skill.owned
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-border bg-muted text-muted-foreground"
                    )}
                  >
                    {skill.name}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm italic text-muted-foreground">
                {COMMON_COPY.noRequiredSkills}
              </p>
            )}
          </section>
        </article>

        <section className="space-y-4 rounded-xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-card-foreground">
            Status Pendaftaran
          </h2>

          {detail.existingApplication ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Status lamaran:</span>
                <StatusBadge
                  status={detail.existingApplication.status}
                  kind="application"
                />
              </div>

              {detail.existingApplication.status ===
                ApplicationStatus.interviewing &&
              detail.existingApplication.interviewScheduledAt ? (
                <div className="space-y-1 rounded-md border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900 dark:bg-blue-950/30">
                  <p className="font-semibold text-blue-900 dark:text-blue-200">
                    Jadwal Wawancara
                  </p>
                  <p>
                    Waktu:{" "}
                    {formatDateTimeId(
                      detail.existingApplication.interviewScheduledAt,
                      detail.existingApplication.interviewTimezone ?? undefined
                    )}
                  </p>
                  {detail.existingApplication.interviewFormat ? (
                    <p>
                      Format:{" "}
                      {
                        INTERVIEW_FORMAT_LABELS[
                          detail.existingApplication.interviewFormat
                        ]
                      }
                    </p>
                  ) : null}
                  {detail.existingApplication.interviewLocation ? (
                    <p>
                      Lokasi:{" "}
                      {isSafeHttpUrl(
                        detail.existingApplication.interviewLocation
                      ) ? (
                        <a
                          href={detail.existingApplication.interviewLocation}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-primary underline"
                        >
                          {detail.existingApplication.interviewLocation}
                        </a>
                      ) : (
                        detail.existingApplication.interviewLocation
                      )}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {detail.existingApplication.feedback ? (
                <div className="rounded-md border border-border bg-muted/40 p-4">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Catatan Penyelenggara
                  </p>
                  <p className="mt-1 whitespace-pre-line text-foreground">
                    {detail.existingApplication.feedback}
                  </p>
                </div>
              ) : null}

              {detail.existingApplication.attachments.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">
                      Dokumen Terlampir
                    </p>
                    <a
                      href={`/api/applications/${detail.existingApplication.id}/download`}
                      className="inline-flex h-7 items-center rounded-md border border-border bg-background px-2.5 text-xs font-medium hover:bg-muted"
                    >
                      Unduh Semua (ZIP)
                    </a>
                  </div>
                  <ul className="space-y-1 text-sm">
                    {detail.existingApplication.attachments.map((att) => (
                      <li key={att.id}>
                        <a
                          href={`/api/files/attachments/${att.id}`}
                          className="font-medium text-primary underline underline-offset-4"
                        >
                          {att.originalFilename}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : detail.status === VacancyStatus.CLOSED ? (
            <div
              role="status"
              className="rounded-md border border-border bg-muted px-4 py-3 text-sm font-medium text-muted-foreground"
            >
              {COMMON_COPY.registrationClosed}
            </div>
          ) : detail.isViewerOrganizer ? (
            <div
              role="status"
              className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-muted-foreground"
            >
              Kamu adalah penyelenggara kegiatan ini dan tidak dapat melamar
              lowongan ini.
            </div>
          ) : !eventDateValid ? (
            <div
              role="status"
              className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-muted-foreground"
            >
              Tanggal kegiatan telah berlalu; pendaftaran tidak lagi tersedia.
            </div>
          ) : canApply ? (
            <ApplicationForm vacancyId={detail.id} />
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}

export default function StudentVacancyDetailPage(
  props: VacancyDetailPageProps
) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat detail lowongan...
        </div>
      }
    >
      <VacancyDetailContent {...props} />
    </Suspense>
  );
}
