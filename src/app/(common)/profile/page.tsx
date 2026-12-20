import { Suspense } from "react";
import { Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { requireUser } from "@/lib/auth/dal";
import { AdminProfileForm } from "@/features/auth/admin-profile-form";
import { ChangePasswordForm } from "@/features/auth/change-password-form";
import { LogoutButton } from "@/features/auth/logout-button";
import { OrganizationProfileForm } from "@/features/organizations/organization-profile-form";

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

        {user.role === Role.organization && user.organizationProfile ? (
          <OrganizationProfileForm
            initialName={user.name}
            username={user.username}
            email={user.email}
            level={user.organizationProfile.level}
            description={user.organizationProfile.description}
            verificationStatus={user.organizationProfile.verificationStatus}
            official={user.organizationProfile.official}
          />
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
