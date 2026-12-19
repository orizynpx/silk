import Link from "next/link";
import { Suspense } from "react";
import { Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { requireRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { StudentSyncClient } from "@/features/students/student-sync-client";

const PAGE_SIZE = 10;

interface StudentSyncPageProps {
  searchParams: Promise<{ page?: string }>;
}

function parseSafePage(raw: string | undefined): number {
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return parsed;
}

function formatDateTimeId(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

async function StudentSyncContent({
  searchParams,
}: StudentSyncPageProps) {
  const user = await requireRole([Role.admin]);
  const resolvedParams = await searchParams;
  const requestedPage = parseSafePage(resolvedParams.page);

  const totalCount = await prisma.studentSyncRun.count();
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const runs = await prisma.studentSyncRun.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      actorName: true,
      fileName: true,
      createdAt: true,
      createdCount: true,
      updatedCount: true,
      skippedCount: true,
      failedCount: true,
    },
  });

  return (
    <AppShell user={{ name: user.name, role: user.role }}>
      <div className="space-y-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Sinkronisasi Mahasiswa
            </h1>
            <p className="text-sm text-muted-foreground">
              Unggah daftar mahasiswa dari database utama kampus untuk membuat
              atau memperbarui akun mahasiswa tanpa pendaftaran mandiri.
            </p>
          </div>
          <a
            href="/templates/student-roster-template.csv"
            download
            className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium shadow-xs hover:bg-muted"
          >
            Unduh Template CSV
          </a>
        </div>

        <StudentSyncClient />

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Riwayat Sinkronisasi</h2>

          {runs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Belum ada riwayat sinkronisasi mahasiswa.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Waktu (WIB)</th>
                    <th className="px-4 py-3">File</th>
                    <th className="px-4 py-3">Admin</th>
                    <th className="px-4 py-3">Dibuat</th>
                    <th className="px-4 py-3">Diperbarui</th>
                    <th className="px-4 py-3">Dilewati</th>
                    <th className="px-4 py-3">Gagal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {runs.map((run) => (
                    <tr key={run.id}>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDateTimeId(run.createdAt)} WIB
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {run.fileName ?? "-"}
                      </td>
                      <td className="px-4 py-3">{run.actorName}</td>
                      <td className="px-4 py-3">{run.createdCount}</td>
                      <td className="px-4 py-3">{run.updatedCount}</td>
                      <td className="px-4 py-3">{run.skippedCount}</td>
                      <td className="px-4 py-3">{run.failedCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 ? (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                Halaman {currentPage} dari {totalPages}
              </span>
              <div className="flex gap-2">
                {currentPage > 1 ? (
                  <Link
                    href={`/admin/student-sync?page=${currentPage - 1}`}
                    className="rounded-md border border-border px-3 py-1.5 hover:bg-muted"
                  >
                    Sebelumnya
                  </Link>
                ) : null}
                {currentPage < totalPages ? (
                  <Link
                    href={`/admin/student-sync?page=${currentPage + 1}`}
                    className="rounded-md border border-border px-3 py-1.5 hover:bg-muted"
                  >
                    Berikutnya
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}

export default function AdminStudentSyncPage(props: StudentSyncPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat halaman sinkronisasi mahasiswa...
        </div>
      }
    >
      <StudentSyncContent {...props} />
    </Suspense>
  );
}
