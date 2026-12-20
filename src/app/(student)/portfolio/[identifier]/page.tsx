import Link from "next/link";
import { Suspense } from "react";
import { Role } from "@prisma/client";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { UserAvatar } from "@/components/shared/user-avatar";
import { requireUser } from "@/lib/auth/dal";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";
import { normalizeIdentifier, uuidSchema } from "@/lib/validation";

interface PortfolioPageProps {
  params: Promise<{ identifier: string }>;
  searchParams: Promise<{ page?: string }>;
}

async function PortfolioContent({ params, searchParams }: PortfolioPageProps) {
  const viewer = await requireUser();
  const { identifier } = await params;
  const resolvedSearch = await searchParams;

  const trimmed = decodeURIComponent(identifier).trim();
  const normalized = normalizeIdentifier(trimmed);
  const isUuid = uuidSchema.safeParse(trimmed).success;

  const student = await prisma.user.findFirst({
    where: {
      role: Role.student,
      OR: [
        ...(isUuid ? [{ id: trimmed }] : []),
        { username: normalized },
        { studentProfile: { nim: trimmed } },
      ],
    },
    select: {
      id: true,
      name: true,
      username: true,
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
    },
  });

  if (!student || !student.studentProfile) {
    notFound();
  }

  const isOwner = viewer.id === student.id;
  const requestedPage = parsePageParam(resolvedSearch.page);

  const totalExperiences = await prisma.experience.count({
    where: { userId: student.id },
  });
  const meta = buildPaginationMeta({
    requestedPage,
    totalItems: totalExperiences,
    searchParams: resolvedSearch,
  });

  const experiences = await prisma.experience.findMany({
    where: { userId: student.id },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      title: true,
      description: true,
    },
  });

  return (
    <AppShell
      user={{
        name: viewer.name,
        role: viewer.role,
        organizesAnyEvent: viewer.organizesAnyEvent,
      }}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <section className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-6 sm:flex-row sm:items-start">
          <div className="flex items-start gap-4">
            <UserAvatar
              userId={student.id}
              name={student.name}
              hasAvatar={Boolean(student.avatarStorageKey)}
              size="lg"
            />
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold tracking-tight text-card-foreground">
                {student.name}
              </h1>
              <p className="font-mono text-xs text-muted-foreground">
                NIM {student.studentProfile.nim} &middot; @{student.username}
              </p>
              <p className="text-sm text-muted-foreground">
                {student.studentProfile.studyProgram},{" "}
                {student.studentProfile.faculty}
                {student.studentProfile.entryYear
                  ? ` · Angkatan ${student.studentProfile.entryYear}`
                  : ""}
              </p>
            </div>
          </div>

          {isOwner ? (
            <Link
              href="/profile"
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
            >
              Ubah Profil
            </Link>
          ) : null}
        </section>

        <section className="space-y-2 rounded-lg border border-border bg-card p-6">
          <h2 className="text-base font-semibold text-card-foreground">
            Tentang
          </h2>
          <p className="whitespace-pre-line text-sm text-muted-foreground">
            {student.studentProfile.bio ?? "Belum ada bio yang ditambahkan."}
          </p>
        </section>

        <section className="space-y-3 rounded-lg border border-border bg-card p-6">
          <h2 className="text-base font-semibold text-card-foreground">
            Keahlian (Skill)
          </h2>
          {student.userSkills.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada keahlian yang ditampilkan.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {student.userSkills.map(({ skill }) => (
                <span
                  key={skill.id}
                  className="rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground"
                >
                  {skill.name}
                </span>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">
            Pengalaman ({totalExperiences})
          </h2>

          {experiences.length === 0 ? (
            <EmptyState
              title="Belum ada pengalaman"
              description="Mahasiswa ini belum menambahkan riwayat pengalaman kepanitiaan atau organisasi."
            />
          ) : (
            <div className="grid gap-3">
              {experiences.map((exp) => (
                <article
                  key={exp.id}
                  className="rounded-lg border border-border bg-card p-5"
                >
                  <h3 className="text-base font-semibold text-card-foreground">
                    {exp.title}
                  </h3>
                  <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
                    {exp.description}
                  </p>
                </article>
              ))}
            </div>
          )}

          <Pagination
            basePath={`/portfolio/${encodeURIComponent(identifier)}`}
            meta={meta}
          />
        </section>
      </div>
    </AppShell>
  );
}

export default function StudentPortfolioPage(props: PortfolioPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat portofolio mahasiswa...
        </div>
      }
    >
      <PortfolioContent {...props} />
    </Suspense>
  );
}
