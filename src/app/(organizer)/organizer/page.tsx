import Link from "next/link";
import { Suspense } from "react";
import { Role, VerificationStatus } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { OfficialBadge } from "@/components/shared/official-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { requireRole } from "@/lib/auth/dal";
import {
  APPLICATION_STATUS_LABELS,
  COMMON_COPY,
  INTERVIEW_FORMAT_LABELS,
  ORGANIZATION_LEVEL_LABELS,
  ORGANIZER_ROLE_LABELS,
  ROLE_LABELS,
} from "@/lib/copy";
import {
  formatCalendarDateId,
  formatDateId,
  formatDateTimeId,
  formatNumberId,
} from "@/lib/datetime";
import { isSafeHttpUrl } from "@/lib/domain/interview";
import { getOrganizerDashboardData } from "@/features/dashboards/organizer";

async function OrganizerDashboardContent() {
  const user = await requireRole([Role.organization, Role.student]);
  const orgProfile = user.organizationProfile;
  const isOrg = user.role === Role.organization;
  const isVerifiedOrStudent =
    user.role === Role.student ||
    orgProfile?.verificationStatus === VerificationStatus.verified;

  const dashboard = isVerifiedOrStudent
    ? await getOrganizerDashboardData(user.id)
    : null;

  return (
    <AppShell
      user={{
        name: user.name,
        role: user.role,
        organizesAnyEvent: user.organizesAnyEvent,
      }}
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">
                Dashboard Penyelenggara
              </h1>
              {isOrg && orgProfile ? (
                <>
                  <StatusBadge
                    status={orgProfile.verificationStatus}
                    kind="verification"
                  />
                  <OfficialBadge
                    official={
                      orgProfile.verificationStatus ===
                        VerificationStatus.verified && orgProfile.official
                    }
                    label="Organisasi Resmi"
                  />
                </>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">
              Selamat datang, {user.name}.
              {isOrg && orgProfile
                ? ` ${ORGANIZATION_LEVEL_LABELS[orgProfile.level]}${
                    orgProfile.verifiedAt
                      ? ` · Terverifikasi sejak ${formatDateId(orgProfile.verifiedAt)}`
                      : ""
                  }`
                : ""}
            </p>
          </div>

          {isVerifiedOrStudent ? (
            <Link
              href="/organizer/events/new"
              className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Buat Kegiatan
            </Link>
          ) : null}
        </div>

        {isOrg && orgProfile?.verificationStatus === VerificationStatus.pending ? (
          <div
            role="status"
            className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {COMMON_COPY.pendingOrgBanner}
          </div>
        ) : null}

        {isOrg &&
        orgProfile?.verificationStatus === VerificationStatus.rejected ? (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            <p>{COMMON_COPY.rejectedOrgBanner}</p>
            <Link
              href="/profile"
              className="inline-block font-medium underline underline-offset-4"
            >
              Perbarui Profil Organisasi
            </Link>
          </div>
        ) : null}

        {dashboard ? (
          <>
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">Total Kegiatan</p>
                <p className="mt-1 text-2xl font-semibold">
                  {formatNumberId(dashboard.totalEvents)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">Lowongan Dibuka</p>
                <p className="mt-1 text-2xl font-semibold">
                  {formatNumberId(dashboard.openVacancies)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">Total Lamaran</p>
                <p className="mt-1 text-2xl font-semibold">
                  {formatNumberId(dashboard.totalApplications)}
                </p>
              </div>
            </section>

            <section className="space-y-3 rounded-lg border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Corong Seleksi</h2>
                {dashboard.funnel.needsReview ? (
                  <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                    {formatNumberId(dashboard.funnel.pending)}{" "}
                    {COMMON_COPY.needsReviewEmphasis}
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-md border border-border p-3">
                  <p className="text-xs text-muted-foreground">
                    {APPLICATION_STATUS_LABELS.pending}
                  </p>
                  <p className="text-xl font-semibold">
                    {formatNumberId(dashboard.funnel.pending)}
                  </p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-xs text-muted-foreground">
                    {APPLICATION_STATUS_LABELS.interviewing}
                  </p>
                  <p className="text-xl font-semibold">
                    {formatNumberId(dashboard.funnel.interviewing)}
                  </p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-xs text-muted-foreground">
                    {APPLICATION_STATUS_LABELS.accepted}
                  </p>
                  <p className="text-xl font-semibold">
                    {formatNumberId(dashboard.funnel.accepted)}
                  </p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-xs text-muted-foreground">
                    {APPLICATION_STATUS_LABELS.rejected}
                  </p>
                  <p className="text-xl font-semibold">
                    {formatNumberId(dashboard.funnel.rejected)}
                  </p>
                </div>
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="space-y-3 rounded-lg border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">Kegiatan Saya</h2>
                  <Link
                    href="/organizer/events"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Kelola semua
                  </Link>
                </div>

                {dashboard.ownEvents.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Belum ada kegiatan yang dikelola.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {dashboard.ownEvents.slice(0, 5).map((ev) => (
                      <li
                        key={ev.id}
                        className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/organizer/events/${ev.id}`}
                              className="text-sm font-semibold text-foreground hover:underline"
                            >
                              {ev.name}
                            </Link>
                            <OfficialBadge official={ev.official} />
                            {ev.isPast ? (
                              <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                                Selesai
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {formatCalendarDateId(ev.eventDate)} &middot;{" "}
                            {ORGANIZER_ROLE_LABELS[ev.myRole]} &middot;{" "}
                            {formatNumberId(ev.vacancyCount)} lowongan &middot;{" "}
                            {formatNumberId(ev.applicantCount)} pelamar
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-3 rounded-lg border border-border bg-card p-5">
                <h2 className="text-base font-semibold">Wawancara Mendatang</h2>

                {dashboard.upcomingInterviews.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Belum ada jadwal wawancara mendatang.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {dashboard.upcomingInterviews.map((item) => (
                      <li
                        key={item.id}
                        className="space-y-1 py-3 text-sm first:pt-0 last:pb-0"
                      >
                        <Link
                          href={`/organizer/applications/${item.applicationId}`}
                          className="font-semibold text-foreground hover:underline"
                        >
                          {item.applicantName} &mdash; {item.division}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {item.eventName} &middot;{" "}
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

              <section className="space-y-3 rounded-lg border border-border bg-card p-5 lg:col-span-2">
                <h2 className="text-base font-semibold">Kolaborator Tim</h2>

                {dashboard.collaborators.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Belum ada kolaborator di kegiatan kamu.
                  </p>
                ) : (
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {dashboard.collaborators.map((collab) => (
                      <li
                        key={collab.userId}
                        className="flex items-center gap-3 rounded-md border border-border p-3"
                      >
                        <UserAvatar
                          userId={collab.userId}
                          name={collab.name}
                          hasAvatar={collab.hasAvatar}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {collab.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {ROLE_LABELS[collab.role]} &middot;{" "}
                            {formatNumberId(collab.sharedEventCount)} kegiatan
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}

export default function OrganizerDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat dashboard penyelenggara...
        </div>
      }
    >
      <OrganizerDashboardContent />
    </Suspense>
  );
}
