"use client";

import { useState, useTransition } from "react";
import { Role } from "@prisma/client";
import { Copy, Download, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserModerationControls } from "@/features/admin/user-moderation-controls";
import {
  issuePasswordResetLinks,
  type BatchPasswordResetLinkResult,
} from "@/features/admin/actions";
import {
  RowSelectionCheckbox,
  SelectAllCheckbox,
  SelectionToolbar,
  TableSelectionProvider,
  useTableSelection,
} from "@/components/shared/table-selection";
import {
  SelectionCsvExport,
  type CsvColumn,
} from "@/components/shared/selection-csv-export";
import { downloadCsv } from "@/lib/client-csv";

export interface AdminUserRow {
  id: string;
  name: string;
  username: string;
  email: string | null;
  role: Role;
  roleLabel: string;
  blockedAt: string | null;
  blockReason: string | null;
  nim: string | null;
  orgLevelLabel: string | null;
}

interface AdminUsersTableProps {
  users: AdminUserRow[];
  tab: "active" | "blocked";
}

const userCsvColumns: CsvColumn[] = [
  { key: "name", label: "Nama" },
  { key: "username", label: "Username" },
  { key: "email", label: "Email" },
  { key: "roleLabel", label: "Peran" },
  { key: "nim", label: "NIM" },
  { key: "orgLevelLabel", label: "Tingkat Organisasi" },
  { key: "statusLabel", label: "Status" },
  { key: "blockReason", label: "Alasan Nonaktif" },
];

function BatchResetLinksButton({
  onIssued,
}: {
  onIssued: (results: BatchPasswordResetLinkResult[]) => void;
}) {
  const { selectedIds } = useTableSelection();
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    startTransition(async () => {
      const res = await issuePasswordResetLinks({
        userIds: [...selectedIds],
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      onIssued(res.data.results);
      if (res.data.issuedCount > 0) {
        toast.success(
          `${res.data.issuedCount} tautan kata sandi dibuat (berlaku 1 jam).`
        );
      }
      if (res.data.failedCount > 0) {
        toast.error(
          `${res.data.failedCount} pengguna tidak dapat dibuatkan tautan.`
        );
      }
    });
  }

  return (
    <Button
      type="button"
      size="xs"
      variant="secondary"
      disabled={isPending}
      onClick={handleClick}
    >
      <KeyRound />
      {isPending ? "Membuat tautan..." : "Buat Tautan Sandi"}
      {selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
    </Button>
  );
}

function BatchResetResults({
  results,
  onClose,
}: {
  results: BatchPasswordResetLinkResult[];
  onClose: () => void;
}) {
  async function handleCopyAll() {
    const urls = results
      .filter((result) => result.url)
      .map(
        (result) =>
          `${result.name} (@${result.username}, ${result.email ?? "-"}): ${result.url}`
      );
    if (urls.length === 0) {
      toast.error("Tidak ada tautan untuk disalin.");
      return;
    }
    try {
      await navigator.clipboard.writeText(urls.join("\n"));
      toast.success(`${urls.length} tautan berhasil disalin.`);
    } catch {
      toast.error("Gagal menyalin tautan. Salin secara manual.");
    }
  }

  async function handleCopyOne(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Tautan berhasil disalin.");
    } catch {
      toast.error("Gagal menyalin tautan. Salin secara manual.");
    }
  }

  function handleExportResults() {
    downloadCsv(
      `hasil-tautan-sandi-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Nama",
        "Username",
        "Email",
        "Tautan Atur Ulang",
        "Berlaku Sampai",
        "Status",
        "Keterangan",
      ],
      results.map((result) => [
        result.name,
        result.username,
        result.email ?? "",
        result.url ?? "",
        result.expiresAt ?? "",
        result.url ? "Berhasil" : "Gagal",
        result.error ?? "",
      ])
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-card-foreground">
            Hasil Tautan Kata Sandi
          </h2>
          <p className="text-xs text-muted-foreground">
            Tautan berlaku 1 jam dan hanya ditampilkan sekali di panel ini.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={handleCopyAll}
          >
            <Copy />
            Salin Semua Tautan
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={handleExportResults}
          >
            <Download />
            Unduh Hasil CSV
          </Button>
          <Button type="button" size="xs" variant="ghost" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        {results.map((result) => (
          <div
            key={result.userId}
            className="rounded-md border border-border bg-muted/30 p-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium text-foreground">{result.name}</p>
                <p className="font-mono text-muted-foreground">
                  @{result.username} &middot; {result.email ?? "-"}
                </p>
              </div>
              {result.url ? (
                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                  Berhasil
                </span>
              ) : (
                <span className="font-medium text-destructive">Gagal</span>
              )}
            </div>
            {result.url ? (
              <div className="mt-2 flex items-center gap-1.5">
                <Input
                  type="text"
                  readOnly
                  value={result.url}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-7 flex-1 font-mono text-xs"
                />
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => handleCopyOne(result.url ?? "")}
                >
                  Salin
                </Button>
              </div>
            ) : (
              <p className="mt-1 text-destructive">{result.error}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminUsersTableContent({
  users,
  tab,
}: AdminUsersTableProps) {
  const { selectedIds } = useTableSelection();
  const [batchResults, setBatchResults] = useState<
    BatchPasswordResetLinkResult[] | null
  >(null);
  const ids = users.map((user) => user.id);
  const csvRows = users.map((user) => ({
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email ?? "",
    roleLabel: user.roleLabel,
    nim: user.nim ?? "",
    orgLevelLabel: user.orgLevelLabel ?? "",
    statusLabel: user.blockedAt ? "Dinonaktifkan" : "Aktif",
    blockReason: user.blockReason ?? "",
  }));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex-1">
          <SelectionToolbar>
            <BatchResetLinksButton onIssued={setBatchResults} />
            <SelectionCsvExport
              rows={csvRows}
              columns={userCsvColumns}
              filename={`pengguna-terpilih-${tab}-${new Date().toISOString().slice(0, 10)}.csv`}
              label="Ekspor Terpilih CSV"
              selectedOnly
            />
          </SelectionToolbar>
        </div>
        <SelectionCsvExport
          rows={csvRows}
          columns={userCsvColumns}
          filename={`pengguna-${tab}-${new Date().toISOString().slice(0, 10)}.csv`}
          label="Ekspor CSV"
          size="sm"
          variant="outline"
        />
      </div>

      {batchResults ? (
        <BatchResetResults
          results={batchResults}
          onClose={() => setBatchResults(null)}
        />
      ) : null}

      {selectedIds.size > 0 ? (
        <p className="text-xs text-muted-foreground">
          {selectedIds.size} dari {users.length} pengguna di halaman ini dipilih.
        </p>
      ) : null}

      <div className="rounded-lg border border-border">
        <Table className="w-full text-left text-sm">
          <TableHeader className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
            <TableRow>
              <TableHead className="w-10 px-4 py-3">
                <SelectAllCheckbox ids={ids} />
              </TableHead>
              <TableHead className="px-4 py-3">Pengguna</TableHead>
              <TableHead className="px-4 py-3">Peran / Info</TableHead>
              {tab === "blocked" ? (
                <TableHead className="px-4 py-3">Alasan Nonaktif</TableHead>
              ) : null}
              <TableHead className="px-4 py-3 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {users.map((u) => (
              <TableRow
                key={u.id}
                data-state={selectedIds.has(u.id) ? "selected" : undefined}
              >
                <TableCell className="px-4 py-3 align-top">
                  <RowSelectionCheckbox
                    id={u.id}
                    label={`Pilih ${u.name}`}
                  />
                </TableCell>
                <TableCell className="px-4 py-3 align-top">
                  <p className="font-medium text-foreground">{u.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    @{u.username} &middot; {u.email ?? "-"}
                  </p>
                </TableCell>
                <TableCell className="px-4 py-3 align-top text-xs">
                  <span className="rounded-md bg-secondary px-2 py-0.5 font-medium text-secondary-foreground">
                    {u.roleLabel}
                  </span>
                  {u.nim ? (
                    <p className="mt-1 font-mono text-muted-foreground">
                      NIM {u.nim}
                    </p>
                  ) : null}
                  {u.orgLevelLabel ? (
                    <p className="mt-1 text-muted-foreground">
                      {u.orgLevelLabel}
                    </p>
                  ) : null}
                </TableCell>
                {tab === "blocked" ? (
                  <TableCell className="px-4 py-3 align-top text-xs text-destructive">
                    {u.blockReason ?? "-"}
                  </TableCell>
                ) : null}
                <TableCell className="px-4 py-3 align-top">
                  <UserModerationControls
                    userId={u.id}
                    userName={u.name}
                    role={u.role}
                    isBlocked={u.blockedAt !== null}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export function AdminUsersTable(props: AdminUsersTableProps) {
  // Reset selection when the paginated/filtered row set changes so batch
  // actions never include users that are no longer visible.
  const selectionKey = props.users.map((user) => user.id).join(",");

  return (
    <TableSelectionProvider key={selectionKey}>
      <AdminUsersTableContent {...props} />
    </TableSelectionProvider>
  );
}
