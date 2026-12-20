import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageLoading } from "@/components/shared/page-loading";
import { Suspense } from "react";
import { Role } from "@prisma/client";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTimeId } from "@/lib/datetime";
import { parsePageParam } from "@/lib/domain/pagination";
import { getAdminAuditLog } from "@/features/admin/audit-queries";

interface AdminAuditLogPageProps {
  searchParams: Promise<{ page?: string }>;
}

async function AdminAuditLogContent({ searchParams }: AdminAuditLogPageProps) {
  await requireRole([Role.admin]);
  const params = await searchParams;
  const requestedPage = parsePageParam(params.page);

  const { items, meta } = await getAdminAuditLog({
    requestedPage,
    searchParams: params,
  });

  return (
          <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Log Audit</h1>
          <p className="text-sm text-muted-foreground">
            Catatan riwayat tindakan sensitif yang bersifat hanya-tambah
            (append-only) dan tidak dapat diubah atau dihapus.
          </p>
        </div>

        {items.length === 0 ? (
          <EmptyState
            title="Belum ada entri log audit"
            description="Tindakan moderasi, sinkronisasi, dan evaluasi lamaran akan tercatat di sini secara otomatis."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table className="w-full text-left text-sm">
              <TableHeader className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <TableRow>
                  <TableHead className="px-4 py-3">Waktu (WIB)</TableHead>
                  <TableHead className="px-4 py-3">Aktor</TableHead>
                  <TableHead className="px-4 py-3">Tindakan</TableHead>
                  <TableHead className="px-4 py-3">Target</TableHead>
                  <TableHead className="px-4 py-3">Detail</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {items.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTimeId(entry.createdAt)}
                    </TableCell>
                    <TableCell className="px-4 py-3 font-medium text-foreground">
                      {entry.actorName}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {entry.actionLabel}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {entry.action}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {entry.targetType}
                      </span>
                      {entry.targetId ? (
                        <p className="font-mono">{entry.targetId}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-xs text-muted-foreground">
                      {entry.metadataSummary}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <Pagination basePath="/admin/audit-log" meta={meta} />
      </div>
  );
}

export default function AdminAuditLogPage(props: AdminAuditLogPageProps) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <AdminAuditLogContent {...props} />
    </Suspense>
  );
}
