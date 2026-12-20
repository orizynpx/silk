"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createUploadTicket } from "@/features/files/actions";
import { submitApplication } from "@/features/applications/actions";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per file

interface ApplicationFormProps {
  vacancyId: string;
}

function formatFileSizeKb(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ApplicationForm({ vacancyId }: ApplicationFormProps) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleAddFiles(event: React.ChangeEvent<HTMLInputElement>) {
    setErrorMessage(null);
    const incoming = Array.from(event.target.files ?? []);
    if (incoming.length === 0) return;

    const validIncoming: File[] = [];
    for (const file of incoming) {
      if (file.size === 0) {
        setErrorMessage(`File "${file.name}" kosong.`);
        return;
      }
      if (file.size > MAX_PDF_SIZE_BYTES) {
        setErrorMessage(`File "${file.name}" melebihi batas maksimal 10 MB.`);
        return;
      }
      if (
        !file.name.toLowerCase().endsWith(".pdf") &&
        file.type !== "application/pdf"
      ) {
        setErrorMessage(`File "${file.name}" harus berformat PDF (.pdf).`);
        return;
      }
      validIncoming.push(file);
    }

    setFiles((prev) => [...prev, ...validIncoming]);
    event.target.value = "";
  }

  function handleRemoveFile(index: number) {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (files.length === 0) {
      setErrorMessage("Unggah minimal 1 dokumen PDF untuk melamar.");
      return;
    }

    setErrorMessage(null);
    startTransition(async () => {
      const supabase = createSupabaseBrowserClient();
      const uploadedAttachments: Array<{
        storageKey: string;
        originalFilename: string;
        size: number;
        mimeType: string;
      }> = [];

      for (const file of files) {
        const ticketRes = await createUploadTicket({
          purpose: "application_attachment",
          filename: file.name,
          size: file.size,
          mimeType: file.type || "application/pdf",
        });

        if (!ticketRes.success) {
          setErrorMessage(ticketRes.error);
          toast.error(ticketRes.error);
          return;
        }

        const { error: uploadError } = await supabase.storage
          .from("application-attachments")
          .uploadToSignedUrl(
            ticketRes.data.storageKey,
            ticketRes.data.token,
            file,
            { contentType: "application/pdf" }
          );

        if (uploadError) {
          const msg = `Gagal mengunggah "${file.name}". Silakan coba lagi.`;
          setErrorMessage(msg);
          toast.error(msg);
          return;
        }

        uploadedAttachments.push({
          storageKey: ticketRes.data.storageKey,
          originalFilename: file.name,
          size: file.size,
          mimeType: file.type || "application/pdf",
        });
      }

      const submitRes = await submitApplication({
        vacancyId,
        attachments: uploadedAttachments,
      });

      if (!submitRes.success) {
        setErrorMessage(submitRes.error);
        toast.error(submitRes.error);
        return;
      }

      setFiles([]);
      toast.success("Lamaran berhasil dikirim.");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">
          Unggah Dokumen Lamaran (PDF, maks. 10 MB per file)
        </p>
        <p className="text-xs text-muted-foreground">
          Kamu dapat melampirkan lebih dari satu file PDF (misalnya CV,
          portofolio, atau KTM). Lamaran yang sudah dikirim tidak dapat diubah
          atau ditarik kembali.
        </p>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {errorMessage}
        </div>
      ) : null}

      <input
        type="file"
        accept=".pdf,application/pdf"
        multiple
        disabled={isPending}
        onChange={handleAddFiles}
        className="block w-full text-sm text-foreground file:mr-4 file:rounded-md file:border file:border-border file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-secondary-foreground hover:file:bg-secondary/80"
      />

      {files.length > 0 ? (
        <ul className="divide-y divide-border rounded-md border border-border">
          {files.map((file, idx) => (
            <li
              key={`${file.name}-${idx}`}
              className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
            >
              <span className="flex min-w-0 items-center gap-2">
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate font-medium">{file.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  ({formatFileSizeKb(file.size)})
                </span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Hapus ${file.name}`}
                disabled={isPending}
                onClick={() => handleRemoveFile(idx)}
                className="rounded text-muted-foreground"
              >
                <X className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      <Button type="submit" disabled={isPending || files.length === 0}>
        {isPending ? "Mengirim Lamaran..." : "Kirim Lamaran"}
      </Button>
    </form>
  );
}
