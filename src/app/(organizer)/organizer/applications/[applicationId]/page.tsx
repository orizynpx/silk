import Link from "next/link";
import { Suspense } from "react";
import { ApplicationStatus } from "@prisma/client";
import { forbidden, notFound } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { requireVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import { COMMON_COPY, INTERVIEW_FORMAT_LABELS } from "@/lib/copy";
import {
  DEFAULT_TIMEZONE,
  formatDateTimeId,
  isValidIanaTimeZone,
} from "@/lib/datetime";
import { isSafeHttpUrl } from "@/lib/domain/interview";
import { prisma } from "@/lib/prisma";
import { uuidSchema } from "@/lib/validation";
import { EvaluationForm } from "@/features/applications/evaluation-form";

interface OrganizerApplicationDetailPageProps {
  params: Promise<{ applicationId: string }>;
}

function formatUtcToDateTimeLocalInput(
  date: Date | null,
  timeZone: string | null
): string {
  if (!date) return "";
  const tz =
    timeZone && isValidIanaTimeZone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  return `${pick("year")}-${pick("month")}-${pick("day")}T${pick("hour")}:${pick("minute")}`;
}

async function OrganizerApplicationDetailContent({
  params,
}: OrganizerApplicationDetailPageProps) {
  const user = await requireVerifiedOrganizerOrStudent();
  const { applicationId } = await params;

  if (!uuidSchema.safeParse(applicationId).success) {
    notFound();
  }

  const application = await prisma.vacancyApplication.findUnique({
    where: { id: applicationId },
    select: {
      id: true,
      status: true,
      feedback: true,
      interviewScheduledAt: true,
      interviewTimezone: true,
      interviewFormat: true,
      interviewLocation: true,
      createdAt: true,
      vacancy: {
        select: {
          id: true,
          division: true,
          eventId: true,
          event: {
            select: {
              id: true,
              name: true,
              organizers: {
                where: { userId: user.id },
                select: { id: true },
                take: 1,
              },
            },
          },
        },
      },
      applicant: {
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          avatarStorageKey: true,
          studentProfile: {
            select: {
              nim: true,
              faculty: true,
              studyProgram: true,
              entryYear: true,
              bio: true,
            },
          },
          userSkills: {
            where: { skill: { blacklisted: false } },
            orderBy: { skill: { name: "asc" } },
            select: {
              skill: {
                select: { id: true, name: true },
              },
            },
          },
          experiences: {
            orderBy: [{ createdAt: "desc" }, { id: "asc" }],
            select: {
              id: true,
              title: true,
              description: true,
            },
          },
        },
      },
      attachments: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          originalFilename: true,
          sizeBytes: true,
        },
      },
    },
  });

  if (!application) {
    notFound();
  }

  if (application.vacancy.event.organizers.length === 0) {
    forbidden();
  }

  const sp = application.applicant.studentProfile;

  return (
    <AppShell
      user={{
        name: user.name,
        role: user.role,
        organizesAnyEvent: user.organizesAnyEvent,
      }}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">
                Tinjau Lamaran
              </h1>
              <StatusBadge status={application.status} kind="application" />
            </div>
            <p className="text-sm text-muted-foreground">
              {application.vacancy.division} &mdash;{" "}
              {application.vacancy.event.name} &middot; Masuk{" "}
              {formatDateTimeId(application.createdAt)}
            </p>
          </div>
          <Link
            href={`/organizer/vacancies/${application.vacancy.id}/applications`}
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            &larr; Daftar Pelamar
          </Link>
        </div>

        <section className="space-y-4 rounded-xl border border-border bg-card p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="flex items-start gap-4">
              <UserAvatar
                userId={application.applicant.id}
                name={application.applicant.name}
                hasAvatar={Boolean(application.applicant.avatarStorageKey)}
                size="lg"
              />
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-card-foreground">
                  {application.applicant.name}
                </h2>
                <p className="font-mono text-xs text-muted-foreground">
                  NIM: {sp?.nim ?? COMMON_COPY.academicNotCompleted} &middot; @
                  {application.applicant.username}
                </p>
                <p className="text-sm text-muted-foreground">
                  {sp
                    ? `${sp.studyProgram}, ${sp.faculty}${
                        sp.entryYear ? ` · Angkatan ${sp.entryYear}` : ""
                      }`
                    : `Informasi akademik: ${COMMON_COPY.academicNotCompleted}`}
                </p>
              </div>
            </div>

            <Link
              href={`/portfolio/${application.applicant.username}`}
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
            >
              Lihat Portofolio
            </Link>
          </div>

          {sp?.bio ? (
            <div className="border-t border-border pt-3 text-sm text-muted-foreground">
              <p className="whitespace-pre-line">{sp.bio}</p>
            </div>
          ) : null}

          <div className="space-y-2 border-t border-border pt-3">
            <h3 className="text-sm font-semibold text-foreground">
              Keahlian (Skill)
            </h3>
            {application.applicant.userSkills.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Belum ada skill yang dicantumkan.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {application.applicant.userSkills.map(({ skill }) => (
                  <span
                    key={skill.id}
                    className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground"
                  >
                    {skill.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <h3 className="text-sm font-semibold text-foreground">
              Pengalaman
            </h3>
            {application.applicant.experiences.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Belum ada pengalaman yang dicantumkan.
              </p>
            ) : (
              <ul className="space-y-2">
                {application.applicant.experiences.map((exp) => (
                  <li
                    key={exp.id}
                    className="rounded-md border border-border p-3 text-sm"
                  >
                    <p className="font-medium text-foreground">{exp.title}</p>
                    <p className="mt-0.5 whitespace-pre-line text-xs text-muted-foreground">
                      {exp.description}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Dokumen Lampiran ({application.attachments.length})
              </h3>
              {application.attachments.length > 0 ? (
                <a
                  href={`/api/applications/${application.id}/download`}
                  className="inline-flex h-8 items-center justify-center rounded-md bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-secondary/80"
                >
                  Unduh Semua (ZIP)
                </a>
              ) : null}
            </div>

            {application.attachments.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Tidak ada dokumen lampiran.
              </p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {application.attachments.map((att) => (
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
            )}
          </div>
        </section>

        {application.status === ApplicationStatus.interviewing &&
        application.interviewScheduledAt ? (
          <section className="space-y-1 rounded-lg border border-blue-200 bg-blue-50/50 p-5 text-sm dark:border-blue-900 dark:bg-blue-950/30">
            <h2 className="font-semibold text-blue-900 dark:text-blue-200">
              Jadwal Wawancara Aktif
            </h2>
            <p>
              Waktu:{" "}
              {formatDateTimeId(
                application.interviewScheduledAt,
                application.interviewTimezone ?? undefined
              )}
            </p>
            {application.interviewFormat ? (
              <p>
                Format: {INTERVIEW_FORMAT_LABELS[application.interviewFormat]}
              </p>
            ) : null}
            {application.interviewLocation ? (
              <p>
                Lokasi:{" "}
                {isSafeHttpUrl(application.interviewLocation) ? (
                  <a
                    href={application.interviewLocation}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-primary underline"
                  >
                    {application.interviewLocation}
                  </a>
                ) : (
                  application.interviewLocation
                )}
              </p>
            ) : null}
          </section>
        ) : null}

        <EvaluationForm
          applicationId={application.id}
          initialStatus={application.status}
          initialFeedback={application.feedback}
          initialInterviewScheduledAt={formatUtcToDateTimeLocalInput(
            application.interviewScheduledAt,
            application.interviewTimezone
          )}
          initialInterviewTimezone={application.interviewTimezone}
          initialInterviewFormat={application.interviewFormat}
          initialInterviewLocation={application.interviewLocation}
        />
      </div>
    </AppShell>
  );
}

export default function OrganizerApplicationDetailPage(
  props: OrganizerApplicationDetailPageProps
) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat detail lamaran...
        </div>
      }
    >
      <OrganizerApplicationDetailContent {...props} />
    </Suspense>
  );
}
