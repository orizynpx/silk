import { PageLoading } from "@/components/shared/page-loading";
import { Suspense } from "react";
import { Role } from "@prisma/client";
import { requireUser } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { AdminProfileForm } from "@/features/auth/admin-profile-form";
import { ChangePasswordForm } from "@/features/auth/change-password-form";
import { LogoutButton } from "@/features/auth/logout-button";
import { OrganizationProfileForm } from "@/features/organizations/organization-profile-form";
import { StudentProfileClient } from "@/features/students/student-profile-client";

async function ProfileContent() {
  const user = await requireUser();

  const [studentSkills, studentExperiences] =
    user.role === Role.student
      ? await Promise.all([
          prisma.userSkill.findMany({
            where: {
              userId: user.id,
              skill: { blacklisted: false },
            },
            orderBy: { skill: { name: "asc" } },
            select: {
              skill: {
                select: { id: true, name: true },
              },
            },
          }),
          prisma.experience.findMany({
            where: { userId: user.id },
            orderBy: [{ createdAt: "desc" }, { id: "asc" }],
            select: {
              id: true,
              title: true,
              description: true,
            },
          }),
        ])
      : [[], []];

  return (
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
            userId={user.id}
            initialName={user.name}
            username={user.username}
            email={user.email}
            hasAvatar={Boolean(user.avatarStorageKey)}
          />
        ) : null}

        {user.role === Role.student && user.studentProfile ? (
          <StudentProfileClient
            userId={user.id}
            name={user.name}
            username={user.username}
            email={user.email}
            hasAvatar={Boolean(user.avatarStorageKey)}
            nim={user.studentProfile.nim}
            faculty={user.studentProfile.faculty}
            studyProgram={user.studentProfile.studyProgram}
            entryYear={user.studentProfile.entryYear}
            bio={user.studentProfile.bio}
            skills={studentSkills.map((row) => row.skill)}
            experiences={studentExperiences}
          />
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
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <ProfileContent />
    </Suspense>
  );
}
