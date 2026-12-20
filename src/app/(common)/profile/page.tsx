import { Suspense } from "react";
import { OrganizationLevel, Role, VerificationStatus } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { requireUser } from "@/lib/auth/dal";
import { AdminProfileForm } from "@/features/auth/admin-profile-form";
import { ChangePasswordForm } from "@/features/auth/change-password-form";
import { LogoutButton } from "@/features/auth/logout-button";

const ORG_LEVEL_LABELS: Record<OrganizationLevel, string> = {
  study_program: "Himpunan Prodi",
  faculty: "BEM-DPM Fakultas",
  university: "UKM-Ormawa Universitas",
};

const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  pending: "Menunggu Verifikasi",
  verified: "Terverifikasi",
  rejected: "Ditolak",
};

async function ProfileContent() {
  const user = await requireUser();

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
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Profil Akun
            </h1>
            <p className="text-sm text-muted-foreground">
              Kelola informasi akun dan keamanan kata sandi kamu.
            </p>
          </div>
          <LogoutButton variant="outline" size="default" />
        </div>

        {user.role === Role.admin ? (
          <AdminProfileForm
            initialName={user.name}
            username={user.username}
            email={user.email}
          />
        ) : null}

        {user.role === Role.student ? (
          <section className="space-y-3 rounded-lg border border-border bg-card p-6">
            <h2 className="text-lg font-semibold text-card-foreground">
              Informasi Mahasiswa
            </h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Nama</dt>
                <dd className="font-medium">{user.name}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">NIM</dt>
                <dd className="font-mono font-medium">
                  {user.studentProfile?.nim ?? "-"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Fakultas</dt>
                <dd className="font-medium">
                  {user.studentProfile?.faculty ?? "-"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Program Studi</dt>
                <dd className="font-medium">
                  {user.studentProfile?.studyProgram ?? "-"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Username</dt>
                <dd className="font-mono font-medium">{user.username}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="font-medium">{user.email ?? "Belum diisi"}</dd>
              </div>
            </dl>
          </section>
        ) : null}

        {user.role === Role.organization ? (
          <section className="space-y-3 rounded-lg border border-border bg-card p-6">
            <h2 className="text-lg font-semibold text-card-foreground">
              Informasi Organisasi
            </h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Nama Organisasi</dt>
                <dd className="font-medium">{user.name}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Tingkat</dt>
                <dd className="font-medium">
                  {user.organizationProfile
                    ? ORG_LEVEL_LABELS[user.organizationProfile.level]
                    : "-"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Status Verifikasi</dt>
                <dd className="font-medium">
                  {user.organizationProfile
                    ? VERIFICATION_LABELS[
                        user.organizationProfile.verificationStatus
                      ]
                    : "-"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Username / Email</dt>
                <dd className="font-mono text-xs">
                  {user.username} / {user.email ?? "-"}
                </dd>
              </div>
            </dl>
          </section>
        ) : null}

        <ChangePasswordForm />
      </div>
    </AppShell>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat profil akun...
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
