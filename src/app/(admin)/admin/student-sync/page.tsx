import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import { Role } from "@prisma/client";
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
  await requireRole([Role.admin]);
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
          <Button
            variant="outline"
            render={<a href="/templates/student-roster-template.csv" download />}
          >
            Unduh Template CSV
          </Button>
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
              <Table className="w-full text-left text-sm">
                <TableHeader className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                  <TableRow>
                    <TableHead className="px-4 py-3">Waktu (WIB)</TableHead>
                    <TableHead className="px-4 py-3">File</TableHead>
                    <TableHead className="px-4 py-3">Admin</TableHead>
                    <TableHead className="px-4 py-3">Dibuat</TableHead>
                    <TableHead className="px-4 py-3">Diperbarui</TableHead>
                    <TableHead className="px-4 py-3">Dilewati</TableHead>
                    <TableHead className="px-4 py-3">Gagal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {runs.map((run) => (
                    <TableRow key={run.id}>
                      <TableCell className="px-4 py-3 whitespace-nowrap">
                        {formatDateTimeId(run.createdAt)} WIB
                      </TableCell>
                      <TableCell className="px-4 py-3 font-mono text-xs">
                        {run.fileName ?? "-"}
                      </TableCell>
                      <TableCell className="px-4 py-3">{run.actorName}</TableCell>
                      <TableCell className="px-4 py-3">{run.createdCount}</TableCell>
                      <TableCell className="px-4 py-3">{run.updatedCount}</TableCell>
                      <TableCell className="px-4 py-3">{run.skippedCount}</TableCell>
                      <TableCell className="px-4 py-3">{run.failedCount}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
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
  );
}

export default function AdminStudentSyncPage(props: StudentSyncPageProps) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <StudentSyncContent {...props} />
    </Suspense>
  );
}
