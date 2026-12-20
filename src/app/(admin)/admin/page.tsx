import Link from "next/link";
import { Suspense } from "react";
import { Role, VerificationStatus } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { requireRole } from "@/lib/auth/dal";
import { ORGANIZATION_LEVEL_LABELS } from "@/lib/copy";
import { formatDateId, formatNumberId } from "@/lib/datetime";
import { OrgModerationControls } from "@/features/admin/org-moderation-controls";
import { getAdminDashboardData } from "@/features/dashboards/admin";

function truncate150(text: string | null): string {
  if (!text) return "-";
  return text.length > 150 ? `${text.slice(0, 150)}...` : text;
}

async function AdminDashboardContent() {
  const user = await requireRole([Role.admin]);
  const data = await getAdminDashboardData();

  return (
    <AppShell user={{ name: user.name, role: user.role }}>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Dashboard Admin
            </h1>
            <p className="text-sm text-muted-foreground">
              Ringkasan kesehatan platform SILK ULM dan antrean verifikasi
              organisasi tertua.
            </p>
          </div>
          <Link
            href="/admin/student-sync"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Sinkronisasi Mahasiswa
          </Link>
        </div>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Mahasiswa</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.students)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Organisasi</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.organizations)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Kegiatan Resmi</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.officialEvents)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Kegiatan Non-Resmi</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.nonOfficialEvents)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Total Lamaran</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.applications)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Total Skill</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.totalSkills)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Skill Diblokir</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatNumberId(data.counts.blacklistedSkills)}
            </p>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold">
                Antrean Verifikasi Organisasi (5 Tertua)
              </h2>
              <p className="text-xs text-muted-foreground">
                Urutan pendaftar tertua terlebih dahulu.
              </p>
            </div>
            <Link
              href="/admin/verifications"
              className="text-xs font-medium text-primary hover:underline"
            >
              Lihat semua verifikasi
            </Link>
          </div>

          {data.pendingOrganizations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Tidak ada organisasi yang menunggu verifikasi saat ini.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {data.pendingOrganizations.map((org) => (
                <li
                  key={org.id}
                  className="flex flex-col justify-between gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">
                      {org.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {ORGANIZATION_LEVEL_LABELS[org.level]} &middot; Daftar{" "}
                      {formatDateId(org.createdAt)}
                    </p>
                    {org.description ? (
                      <p className="text-xs text-muted-foreground">
                        {truncate150(org.description)}
                      </p>
                    ) : null}
                  </div>

                  <OrgModerationControls
                    organizationId={org.id}
                    verificationStatus={VerificationStatus.pending}
                    official={false}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat dashboard admin...
        </div>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}
