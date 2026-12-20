import { Suspense } from "react";
import { Role, VerificationStatus } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { requireRole } from "@/lib/auth/dal";

async function OrganizerDashboardContent() {
  const user = await requireRole([Role.organization, Role.student]);
  const orgStatus = user.organizationProfile?.verificationStatus;

  return (
    <AppShell
      user={{
        name: user.name,
        role: user.role,
        organizesAnyEvent: user.organizesAnyEvent,
      }}
    >
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Dashboard Penyelenggara
          </h1>
          <p className="text-sm text-muted-foreground">
            Selamat datang, {user.name}.
          </p>
        </div>

        {user.role === Role.organization &&
        orgStatus === VerificationStatus.pending ? (
          <div
            role="status"
            className="rounded-lg border border-border bg-muted px-4 py-3 text-sm text-foreground"
          >
            Akun sedang ditinjau admin — kamu belum dapat membuat kegiatan.
          </div>
        ) : null}

        {user.role === Role.organization &&
        orgStatus === VerificationStatus.rejected ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            Verifikasi organisasi ditolak. Perbarui profil organisasi kamu untuk
            mengajukan verifikasi ulang atau hubungi admin.
          </div>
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
