"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Role } from "@prisma/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  blockUser,
  deleteUser,
  issuePasswordResetLink,
  unblockUser,
} from "@/features/admin/actions";

interface UserModerationControlsProps {
  userId: string;
  userName: string;
  role: Role;
  isBlocked: boolean;
}

export function UserModerationControls({
  userId,
  userName,
  role,
  isBlocked,
}: UserModerationControlsProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "block" | "delete">("idle");
  const [reason, setReason] = useState("");
  const [issuedUrl, setIssuedUrl] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (role === Role.admin) {
    return (
      <span className="text-xs text-muted-foreground">
        Admin Utama (Dilindungi)
      </span>
    );
  }

  function handleIssueLink() {
    startTransition(async () => {
      const res = await issuePasswordResetLink({ userId });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      setIssuedUrl(res.data.url);
      toast.success("Tautan atur ulang kata sandi (berlaku 1 jam) dibuat.");
    });
  }

  async function handleCopyLink() {
    if (!issuedUrl) return;
    try {
      await navigator.clipboard.writeText(issuedUrl);
      toast.success("Tautan berhasil disalin.");
    } catch {
      toast.error("Gagal menyalin tautan. Salin secara manual.");
    }
  }

  function handleBlock() {
    const trimmed = reason.trim();
    if (!trimmed) {
      toast.error("Alasan penonaktifan wajib diisi.");
      return;
    }
    startTransition(async () => {
      const res = await blockUser({ userId, reason: trimmed });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      setMode("idle");
      setReason("");
      toast.success(`Akun "${userName}" dinonaktifkan.`);
      router.refresh();
    });
  }

  function handleUnblock() {
    startTransition(async () => {
      const res = await unblockUser({ userId });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success(`Akun "${userName}" diaktifkan kembali.`);
      router.refresh();
    });
  }

  function handleDelete() {
    startTransition(async () => {
      const res = await deleteUser({ userId, confirmation: true });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      setMode("idle");
      toast.success(`Akun "${userName}" dihapus permanen.`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-2 text-right">
      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
        {!isBlocked ? (
          <>
            <Button
              type="button"
              size="xs"
              variant="secondary"
              disabled={isPending}
              onClick={handleIssueLink}
            >
              Buat Tautan Sandi
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={isPending}
              onClick={() => setMode(mode === "block" ? "idle" : "block")}
            >
              Nonaktifkan
            </Button>
          </>
        ) : (
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={isPending}
            onClick={handleUnblock}
          >
            Aktifkan
          </Button>
        )}

        <Button
          type="button"
          size="xs"
          variant="destructive"
          disabled={isPending}
          onClick={() => setMode(mode === "delete" ? "idle" : "delete")}
        >
          Hapus Permanen
        </Button>
      </div>

      {issuedUrl ? (
        <div className="mt-2 space-y-1.5 rounded-md border border-border bg-muted/50 p-2.5 text-left text-xs">
          <p className="font-medium text-foreground">
            Tautan sekali pakai (berlaku 1 jam, tanpa email):
          </p>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              readOnly
              value={issuedUrl}
              className="h-7 flex-1 rounded border border-input bg-background px-2 font-mono text-xs"
            />
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={handleCopyLink}
            >
              Salin
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "block" ? (
        <div className="mt-2 flex flex-col gap-2 rounded-md border border-border bg-muted/40 p-2.5 text-left">
          <input
            type="text"
            maxLength={255}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Alasan penonaktifan (wajib, maks. 255 karakter)"
            className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs"
          />
          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              size="xs"
              variant="destructive"
              disabled={isPending}
              onClick={handleBlock}
            >
              {isPending ? "Memproses..." : "Konfirmasi Nonaktifkan"}
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={isPending}
              onClick={() => setMode("idle")}
            >
              Batal
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "delete" ? (
        <div className="mt-2 flex flex-wrap items-center justify-end gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
          <span>
            Hapus permanen &ldquo;{userName}&rdquo; beserta seluruh data
            terkait?
          </span>
          <Button
            type="button"
            size="xs"
            variant="destructive"
            disabled={isPending}
            onClick={handleDelete}
          >
            {isPending ? "Menghapus..." : "Ya, Hapus Permanen"}
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={isPending}
            onClick={() => setMode("idle")}
          >
            Batal
          </Button>
        </div>
      ) : null}
    </div>
  );
}
