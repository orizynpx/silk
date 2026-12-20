import Link from "next/link";
import { Suspense } from "react";
import { Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { OfficialBadge } from "@/components/shared/official-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireRole } from "@/lib/auth/dal";
import {
  APPLICATION_STATUS_LABELS,
  INTERVIEW_FORMAT_LABELS,
} from "@/lib/copy";
import {
  formatCalendarDateId,
  formatDateTimeId,
  formatNumberId,
} from "@/lib/datetime";
import { isSafeHttpUrl } from "@/lib/domain/interview";
import { getStudentDashboardData } from "@/features/dashboards/student";

async function StudentDashboardContent() {
  const user = await requireRole([Role.student]);
  const data = await getStudentDashboardData(user.id);

  return (
    <AppShell
      user={{
        name: user.name,
        role: user.role,
        organizesAnyEvent: user.organizesAnyEvent,
      }}
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Dashboard Mahasiswa
            </h1>
            <p className="text-sm text-muted-foreground">
              Selamat datang, {user.name}. Pantau lamaran, rekomendasi lowongan,
              dan jadwal wawancara kamu.
            </p>
          </div>
          <Link
            href="/student/explore"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Eksplorasi Lowongan
          </Link>
        </div>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Total Lamaran</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.total)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              {APPLICATION_STATUS_LABELS.pending}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.pending)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              {APPLICATION_STATUS_LABELS.interviewing}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.interviewing)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              {APPLICATION_STATUS_LABELS.accepted}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.accepted)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              {APPLICATION_STATUS_LABELS.rejected}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.rejected)}
            </p>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3 rounded-lg border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                Rekomendasi Lowongan untuk Kamu
              </h2>
              <Link
                href="/student/explore"
                className="text-xs font-medium text-primary hover:underline"
              >
                Lihat semua
              </Link>
            </div>

            {!data.hasSkills ? (
              <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                Lengkapi tag skill di{" "}
                <Link
                  href="/profile"
                  className="font-medium text-primary underline"
                >
                  halaman profil
                </Link>{" "}
                untuk mendapatkan rekomendasi lowongan yang sesuai dengan
                keahlian kamu.
              </div>
            ) : data.recommendations.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Belum ada rekomendasi lowongan baru yang cocok dengan skill kamu
                saat ini.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.recommendations.map((rec) => (
                  <li
                    key={rec.id}
                    className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/student/vacancies/${rec.id}`}
                          className="text-sm font-semibold text-foreground hover:underline"
                        >
                          {rec.division}
                        </Link>
                        <OfficialBadge official={rec.official} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {rec.eventName} &middot;{" "}
                        {formatCalendarDateId(rec.eventDate)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                      Cocok {rec.matchedCount}/{rec.requiredCount}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3 rounded-lg border border-border bg-card p-5">
            <h2 className="text-base font-semibold">Wawancara Mendatang</h2>

            {data.upcomingInterviews.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Belum ada jadwal wawancara mendatang.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.upcomingInterviews.map((item) => (
                  <li
                    key={item.id}
                    className="space-y-1 py-3 text-sm first:pt-0 last:pb-0"
                  >
                    <Link
                      href={`/student/vacancies/${item.vacancyId}`}
                      className="font-semibold text-foreground hover:underline"
                    >
                      {item.division} &mdash; {item.eventName}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTimeId(
                        item.interviewScheduledAt,
                        item.interviewTimezone ?? undefined
                      )}
                      {item.interviewFormat
                        ? ` · ${INTERVIEW_FORMAT_LABELS[item.interviewFormat]}`
                        : ""}
                    </p>
                    {item.interviewLocation ? (
                      <p className="text-xs">
                        Lokasi:{" "}
                        {isSafeHttpUrl(item.interviewLocation) ? (
                          <a
                            href={item.interviewLocation}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-primary underline"
                          >
                            {item.interviewLocation}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">
                            {item.interviewLocation}
                          </span>
                        )}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3 rounded-lg border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Lamaran Terbaru</h2>
              <Link
                href="/student/applications"
                className="text-xs font-medium text-primary hover:underline"
              >
                Lihat semua
              </Link>
            </div>

            {data.latestApplications.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Kamu belum mengajukan lamaran kepanitiaan.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.latestApplications.map((app) => (
                  <li
                    key={app.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <Link
                        href={`/student/vacancies/${app.vacancyId}`}
                        className="text-sm font-medium text-foreground hover:underline"
                      >
                        {app.division}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {app.eventName} &middot;{" "}
                        {formatDateTimeId(app.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={app.status} kind="application" />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3 rounded-lg border border-border bg-card p-5">
            <h2 className="text-base font-semibold">Catatan Penolakan</h2>

            {data.rejectionNotes.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Tidak ada catatan penolakan.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.rejectionNotes.map((note) => (
                  <li
                    key={note.id}
                    className="space-y-1 py-3 text-sm first:pt-0 last:pb-0"
                  >
                    <Link
                      href={`/student/vacancies/${note.vacancyId}`}
                      className="font-semibold text-foreground hover:underline"
                    >
                      {note.division} &mdash; {note.eventName}
                    </Link>
                    <p className="whitespace-pre-line text-xs text-muted-foreground">
                      {note.feedback}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}

export default function StudentDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat dashboard mahasiswa...
        </div>
      }
    >
      <StudentDashboardContent />
    </Suspense>
  );
}
