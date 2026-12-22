"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileInput } from "@/components/shared/file-input";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import {
  createRosterUploadTicket,
  runStudentSync,
} from "@/features/students/actions";
import {
  MAX_ROSTER_FILE_SIZE_BYTES,
  type StudentSyncSummary,
} from "@/features/students/schemas";

export function StudentSyncClient() {
  const router = useRouter();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [summary, setSummary] = useState<StudentSyncSummary | null>(null);
  // Bumped after a successful sync to remount FileInput, clearing the native
  // value (bug: stale-form-state). router.refresh() keeps client state.
  const [fileInputKey, setFileInputKey] = useState(0);
  const [isPending, startTransition] = useTransition();

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    setErrorMessage(null);
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    // A rejected file is cleared from the native input too, so the status
    // text never shows it and the same file can be picked again after fixing.
    const rejectFile = (message: string) => {
      setErrorMessage(message);
      setSelectedFile(null);
      event.target.value = "";
    };

    if (!file.name.toLowerCase().endsWith(".csv")) {
      rejectFile("File harus berformat CSV (.csv).");
      return;
    }
    if (file.size === 0) {
      rejectFile("File CSV tidak boleh kosong.");
      return;
    }
    if (file.size > MAX_ROSTER_FILE_SIZE_BYTES) {
      rejectFile("Ukuran file CSV maksimal 10 MB.");
      return;
    }
    setSelectedFile(file);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile) {
      setErrorMessage("Pilih file CSV terlebih dahulu.");
      return;
    }

    setErrorMessage(null);
    setSummary(null);

    startTransition(async () => {
      const ticketRes = await createRosterUploadTicket({
        filename: selectedFile.name,
        size: selectedFile.size,
        mimeType: selectedFile.type || "text/csv",
      });

      if (!ticketRes.success) {
        setErrorMessage(ticketRes.error);
        toast.error(ticketRes.error);
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error: uploadError } = await supabase.storage
        .from("rosters")
        .uploadToSignedUrl(
          ticketRes.data.storageKey,
          ticketRes.data.token,
          selectedFile,
          { contentType: "text/csv" }
        );

      if (uploadError) {
        const msg = "Gagal mengunggah file CSV ke penyimpanan.";
        setErrorMessage(msg);
        toast.error(msg);
        return;
      }

      const syncRes = await runStudentSync({
        storageKey: ticketRes.data.storageKey,
        fileName: selectedFile.name,
      });

      if (!syncRes.success) {
        setErrorMessage(syncRes.error);
        toast.error(syncRes.error);
        router.refresh();
        return;
      }

      setSummary(syncRes.data);
      setSelectedFile(null);
      setFileInputKey((k) => k + 1);
      toast.success("Sinkronisasi data mahasiswa selesai.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-lg border border-border bg-card p-6"
      >
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-card-foreground">
            Unggah File CSV Mahasiswa
          </h2>
          <p className="text-sm text-muted-foreground">
            Format kolom wajib: <code>nim</code>, <code>name</code>,{" "}
            <code>faculty</code>, <code>study_program</code>. Kolom opsional:{" "}
            <code>email</code>, <code>entry_year</code>.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <FileInput
            key={fileInputKey}
            accept=".csv,text/csv"
            onChange={handleFileChange}
            disabled={isPending}
            selectedLabel={selectedFile?.name}
            className="flex-1"
          />
          <Button type="submit" disabled={isPending || !selectedFile}>
            {isPending ? "Memproses..." : "Jalankan Sinkronisasi"}
          </Button>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {errorMessage}
          </div>
        ) : null}
      </form>

      {summary ? (
        <Card className="p-6 gap-4">
          <h3 className="text-base font-semibold text-card-foreground">
            Ringkasan Hasil Sinkronisasi
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Dibuat</p>
              <p className="text-2xl font-semibold">{summary.created}</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Diperbarui</p>
              <p className="text-2xl font-semibold">{summary.updated}</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Dilewati</p>
              <p className="text-2xl font-semibold">{summary.skipped}</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Gagal</p>
              <p className="text-2xl font-semibold">{summary.failed}</p>
            </div>
          </div>

          {summary.conflicts.length > 0 ? (
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-foreground">
                Daftar Konflik / Baris Dilewati ({summary.conflicts.length})
              </h4>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table className="w-full text-left text-sm">
                  <TableHeader className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                    <TableRow>
                      <TableHead className="px-4 py-2">Baris</TableHead>
                      <TableHead className="px-4 py-2">Alasan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-border">
                    {summary.conflicts.map((conflict, idx) => (
                      <TableRow key={`${conflict.rowNumber}-${idx}`}>
                        <TableCell className="px-4 py-2 font-mono">
                          {conflict.rowNumber > 0 ? conflict.rowNumber : "Header/File"}
                        </TableCell>
                        <TableCell className="px-4 py-2">{conflict.reason}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Tidak ada konflik pada proses sinkronisasi ini.
            </p>
          )}
        </Card>
      ) : null}
    </div>
  );
}
